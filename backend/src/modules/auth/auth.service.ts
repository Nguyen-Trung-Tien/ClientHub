import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import argon2 from 'argon2';
import { and, eq, isNull } from 'drizzle-orm';
import {
  ACCESS_TOKEN_COOKIE,
  type JwtPayload,
  REFRESH_TOKEN_COOKIE,
} from '../../common/guards/jwt-auth.guard';
import { AppException } from '../../common/exceptions/app.exception';
import { generateSecureToken, sha256 } from '../../common/utils/crypto.util';
import type { EnvConfig } from '../../config/env.schema';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import { refreshTokens, users } from '../../database/schema';
import type { UserRole, UserStatus } from '../../database/schema/enums';

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
}

export interface UserProfile extends UserSummary {
  status: UserStatus;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface RequestMeta {
  userAgent: string | null;
  ipAddress: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async login(
    email: string,
    password: string,
    meta: RequestMeta,
  ): Promise<{ user: UserSummary; tokens: AuthTokens }> {
    const normalizedEmail = email.trim().toLowerCase();

    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        passwordHash: users.passwordHash,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
      })
      .from(users)
      .where(and(eq(users.email, normalizedEmail), isNull(users.deletedAt)))
      .limit(1);

    if (!user || !user.passwordHash) {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        HttpStatus.UNAUTHORIZED,
        'Invalid email or password.',
      );
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, password);
    if (!isPasswordValid) {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        HttpStatus.UNAUTHORIZED,
        'Invalid email or password.',
      );
    }

    if (user.status === 'SUSPENDED') {
      throw new AppException(
        'AUTH_ACCOUNT_SUSPENDED',
        HttpStatus.FORBIDDEN,
        'Your account has been suspended.',
      );
    }

    if (user.status !== 'ACTIVE') {
      throw new AppException(
        'AUTH_INVALID_CREDENTIALS',
        HttpStatus.UNAUTHORIZED,
        'Account is not active.',
      );
    }

    const tokens = await this.issueTokenPair(
      { id: user.id, email: user.email, role: user.role },
      crypto.randomUUID(),
      meta,
    );

    await this.db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        avatarUrl: user.avatarUrl,
      },
      tokens,
    };
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta,
  ): Promise<AuthTokens> {
    if (!rawRefreshToken) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Refresh token is missing.',
      );
    }

    const tokenHash = sha256(rawRefreshToken);
    const now = new Date();

    const [existing] = await this.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);

    if (!existing) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Refresh token is invalid.',
      );
    }

    // Reuse Detection: revoke entire family if a previously revoked token is presented
    if (existing.revokedAt !== null) {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.familyId, existing.familyId),
            isNull(refreshTokens.revokedAt),
          ),
        );

      throw new AppException(
        'AUTH_TOKEN_REUSED',
        HttpStatus.UNAUTHORIZED,
        'Refresh token reuse detected. All sessions in this family have been revoked.',
      );
    }

    if (existing.expiresAt <= now) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Refresh token has expired.',
      );
    }

    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(and(eq(users.id, existing.userId), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'User not found.',
      );
    }

    if (user.status === 'SUSPENDED') {
      throw new AppException(
        'AUTH_ACCOUNT_SUSPENDED',
        HttpStatus.FORBIDDEN,
        'Your account has been suspended.',
      );
    }

    const newRawRefreshToken = generateSecureToken(64);
    const newTokenHash = sha256(newRawRefreshToken);
    const ttlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', {
      infer: true,
    });
    const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

    await this.db.transaction(async (tx) => {
      await tx
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(eq(refreshTokens.id, existing.id));

      await tx.insert(refreshTokens).values({
        id: crypto.randomUUID(),
        userId: user.id,
        familyId: existing.familyId,
        tokenHash: newTokenHash,
        expiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      });
    });

    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      accessToken,
      refreshToken: newRawRefreshToken,
    };
  }

  async logout(
    userId: string,
    rawRefreshToken: string | undefined,
    allDevices: boolean,
  ): Promise<void> {
    const now = new Date();

    if (allDevices) {
      await this.db
        .update(refreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(refreshTokens.userId, userId),
            isNull(refreshTokens.revokedAt),
          ),
        );
      return;
    }

    if (rawRefreshToken) {
      const tokenHash = sha256(rawRefreshToken);
      const [existing] = await this.db
        .select({ familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, tokenHash))
        .limit(1);

      if (existing) {
        await this.db
          .update(refreshTokens)
          .set({ revokedAt: now })
          .where(
            and(
              eq(refreshTokens.familyId, existing.familyId),
              isNull(refreshTokens.revokedAt),
            ),
          );
      }
    }
  }

  async getMe(userId: string): Promise<UserProfile> {
    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
        avatarUrl: users.avatarUrl,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'User profile not found.',
      );
    }

    return user;
  }

  getCookieOptions(): {
    accessCookieName: string;
    refreshCookieName: string;
    accessMaxAgeSeconds: number;
    refreshMaxAgeSeconds: number;
    secure: boolean;
  } {
    const refreshTtlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', {
      infer: true,
    });
    const secure = this.configService.get('COOKIE_SECURE', { infer: true });

    return {
      accessCookieName: ACCESS_TOKEN_COOKIE,
      refreshCookieName: REFRESH_TOKEN_COOKIE,
      accessMaxAgeSeconds: 15 * 60,
      refreshMaxAgeSeconds: refreshTtlDays * 24 * 60 * 60,
      secure,
    };
  }

  private async issueTokenPair(
    user: { id: string; email: string; role: UserRole },
    familyId: string,
    meta: RequestMeta,
  ): Promise<AuthTokens> {
    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const rawRefreshToken = generateSecureToken(64);
    const tokenHash = sha256(rawRefreshToken);
    const ttlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', {
      infer: true,
    });
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    await this.db.insert(refreshTokens).values({
      id: crypto.randomUUID(),
      userId: user.id,
      familyId,
      tokenHash,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
    };
  }

  private async signAccessToken(payload: JwtPayload): Promise<string> {
    const secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    const ttl = this.configService.get('JWT_ACCESS_TTL', { infer: true });
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: ttl as `${number}${'s' | 'm' | 'h' | 'd'}`,
    });
  }
}
