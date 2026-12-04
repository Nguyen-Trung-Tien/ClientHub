import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
} from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import {
  generateSecureToken,
  sha256,
} from '../../common/utils/crypto.util';
import {
  buildPaginatedResult,
  decodeCursor,
  type PaginatedResult,
} from '../../common/utils/cursor-pagination.util';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  auditLogs,
  projectMembers,
  projects,
  users,
} from '../../database/schema';
import type {
  ProjectMemberRole,
  UserRole,
  UserStatus,
} from '../../database/schema/enums';
import type {
  InviteUserDto,
  ListUsersQueryDto,
  UpdateUserStatusDto,
} from './dto/users.dto';

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  avatarUrl: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

@Injectable()
export class UsersService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async listUsers(
    query: ListUsersQueryDto,
    actor: AuthUser,
  ): Promise<PaginatedResult<UserListItem>> {
    const limit = query.limit ?? 20;
    const conditions: SQL[] = [isNull(users.deletedAt)];

    if (query.role) {
      conditions.push(eq(users.role, query.role));
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(users.fullName, pattern),
        ilike(users.email, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    if (actor.role === 'PROJECT_MANAGER') {
      const pmProjectsSubquery = this.db
        .select({ projectId: projectMembers.projectId })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.userId, actor.id),
            isNull(projectMembers.deletedAt),
          ),
        );

      const sharedUsersSubquery = this.db
        .select({ userId: projectMembers.userId })
        .from(projectMembers)
        .where(
          and(
            inArray(projectMembers.projectId, pmProjectsSubquery),
            isNull(projectMembers.deletedAt),
          ),
        );

      conditions.push(inArray(users.id, sharedUsersSubquery));
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCond = or(
        lt(users.createdAt, createdAt),
        and(eq(users.createdAt, createdAt), lt(users.id, id)),
      );
      if (cursorCond) {
        conditions.push(cursorCond);
      }
    }

    const rows = await this.db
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
      .where(and(...conditions))
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(limit + 1);

    return buildPaginatedResult(rows, limit);
  }

  async inviteUser(
    dto: InviteUserDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ userId: string; inviteExpiresAt: Date }> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    if (actor.role === 'PROJECT_MANAGER') {
      if (dto.role !== 'CLIENT') {
        throw new AppException(
          'FORBIDDEN_ROLE',
          HttpStatus.FORBIDDEN,
          'Project managers can only invite CLIENT users.',
        );
      }
      if (!dto.projectId) {
        throw new AppException(
          'VALIDATION_FAILED',
          HttpStatus.BAD_REQUEST,
          'projectId is required when a Project Manager invites a client.',
        );
      }

      const [pmMembership] = await this.db
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, dto.projectId),
            eq(projectMembers.userId, actor.id),
            isNull(projectMembers.deletedAt),
          ),
        )
        .limit(1);

      if (!pmMembership) {
        throw new AppException(
          'FORBIDDEN_PROJECT_ACCESS',
          HttpStatus.FORBIDDEN,
          'Access to this project is denied.',
        );
      }
    }

    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, normalizedEmail), isNull(users.deletedAt)))
      .limit(1);

    if (existing) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        HttpStatus.CONFLICT,
        'A user with this email already exists.',
      );
    }

    if (dto.projectId) {
      const [project] = await this.db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, dto.projectId), isNull(projects.deletedAt)))
        .limit(1);

      if (!project) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project not found.',
        );
      }
    }

    const rawToken = generateSecureToken(32);
    const inviteTokenHash = sha256(rawToken);
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);
    const userId = crypto.randomUUID();

    await this.db.transaction(async (tx) => {
      await tx.insert(users).values({
        id: userId,
        email: normalizedEmail,
        fullName: dto.fullName.trim(),
        role: dto.role,
        status: 'INVITED',
        inviteTokenHash,
        inviteExpiresAt,
      });

      if (dto.projectId && dto.role !== 'SUPER_ADMIN') {
        const projectRole: ProjectMemberRole = dto.role;
        await tx.insert(projectMembers).values({
          id: crypto.randomUUID(),
          projectId: dto.projectId,
          userId,
          projectRole,
          addedBy: actor.id,
        });
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: dto.projectId ?? null,
        actorId: actor.id,
        action: 'USER_INVITED',
        entityType: 'USER',
        entityId: userId,
        beforeState: null,
        afterState: {
          email: normalizedEmail,
          role: dto.role,
          projectId: dto.projectId ?? null,
        },
        ipAddress: ipAddress ?? null,
      });
    });

    return { userId, inviteExpiresAt };
  }

  async updateUserStatus(
    userId: string,
    dto: UpdateUserStatusDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ id: string; status: UserStatus }> {
    if (userId === actor.id && dto.status === 'SUSPENDED') {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'You cannot suspend your own account.',
      );
    }

    return this.db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          id: users.id,
          status: users.status,
        })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .limit(1);

      if (!target) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'User not found.',
        );
      }

      const [updated] = await tx
        .update(users)
        .set({
          status: dto.status,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          status: users.status,
        });

      if (!updated) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'User not found.',
        );
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: null,
        actorId: actor.id,
        action: 'USER_STATUS_UPDATED',
        entityType: 'USER',
        entityId: userId,
        beforeState: { status: target.status },
        afterState: { status: updated.status },
        ipAddress: ipAddress ?? null,
      });

      return updated;
    });
  }
}
