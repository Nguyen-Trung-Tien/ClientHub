import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { and, eq, isNull } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import type { EnvConfig } from '../../config/env.schema';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import { users } from '../../database/schema';
import type { UserRole } from '../../database/schema/enums';
import type { AuthUser } from '../decorators/current-user.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AppException } from '../exceptions/app.exception';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}

export const ACCESS_TOKEN_COOKIE = 'ch_access_token';
export const REFRESH_TOKEN_COOKIE = 'ch_refresh_token';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<FastifyRequest & { user?: AuthUser }>();

    const token = this.extractToken(request);
    if (!token) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Access token is missing or expired.',
      );
    }

    let payload: JwtPayload;
    try {
      const secret = this.configService.get('JWT_ACCESS_SECRET', {
        infer: true,
      });
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret,
      });
    } catch {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'Access token is invalid or expired.',
      );
    }

    const [user] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(and(eq(users.id, payload.sub), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'User account not found.',
      );
    }

    if (user.status === 'SUSPENDED') {
      throw new AppException(
        'AUTH_ACCOUNT_SUSPENDED',
        HttpStatus.FORBIDDEN,
        'User account has been suspended.',
      );
    }

    if (user.status !== 'ACTIVE') {
      throw new AppException(
        'AUTH_TOKEN_EXPIRED',
        HttpStatus.UNAUTHORIZED,
        'User account is not active.',
      );
    }

    request.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    };

    return true;
  }

  private extractToken(request: FastifyRequest): string | undefined {
    const cookieToken = request.cookies?.[ACCESS_TOKEN_COOKIE];
    if (cookieToken) {
      return cookieToken;
    }

    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }

    return undefined;
  }
}
