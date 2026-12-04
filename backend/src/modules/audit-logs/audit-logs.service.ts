import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
} from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import {
  buildPaginatedResult,
  decodeCursor,
  type PaginatedResult,
} from '../../common/utils/cursor-pagination.util';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import { auditLogs, projectMembers, users } from '../../database/schema';
import type { UserRole } from '../../database/schema/enums';
import type { ListAuditLogsQueryDto } from './dto/audit-logs.dto';

export interface AuditLogDto {
  id: string;
  projectId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
  actor: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
}

@Injectable()
export class AuditLogsService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async listAuditLogs(
    query: ListAuditLogsQueryDto,
    actor: AuthUser,
  ): Promise<PaginatedResult<AuditLogDto>> {
    const limit = query.limit ?? 20;
    const conditions: SQL[] = [];

    if (actor.role === 'PROJECT_MANAGER') {
      if (query.projectId) {
        const [membership] = await this.db
          .select({ id: projectMembers.id })
          .from(projectMembers)
          .where(
            and(
              eq(projectMembers.projectId, query.projectId),
              eq(projectMembers.userId, actor.id),
              isNull(projectMembers.deletedAt),
            ),
          )
          .limit(1);

        if (!membership) {
          throw new AppException(
            'FORBIDDEN_PROJECT_ACCESS',
            HttpStatus.FORBIDDEN,
            'Access to this project audit logs is denied.',
          );
        }
        conditions.push(eq(auditLogs.projectId, query.projectId));
      } else {
        const pmProjectsSubquery = this.db
          .select({ projectId: projectMembers.projectId })
          .from(projectMembers)
          .where(
            and(
              eq(projectMembers.userId, actor.id),
              isNull(projectMembers.deletedAt),
            ),
          );
        conditions.push(inArray(auditLogs.projectId, pmProjectsSubquery));
      }
    } else if (query.projectId) {
      conditions.push(eq(auditLogs.projectId, query.projectId));
    }

    if (query.entityType) {
      conditions.push(eq(auditLogs.entityType, query.entityType));
    }

    if (query.action) {
      conditions.push(eq(auditLogs.action, query.action));
    }

    if (query.actorId) {
      conditions.push(eq(auditLogs.actorId, query.actorId));
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCond = or(
        lt(auditLogs.createdAt, createdAt),
        and(eq(auditLogs.createdAt, createdAt), lt(auditLogs.id, id)),
      );
      if (cursorCond) {
        conditions.push(cursorCond);
      }
    }

    const rows = await this.db
      .select({
        id: auditLogs.id,
        projectId: auditLogs.projectId,
        actorId: auditLogs.actorId,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        beforeState: auditLogs.beforeState,
        afterState: auditLogs.afterState,
        ipAddress: auditLogs.ipAddress,
        createdAt: auditLogs.createdAt,
        actor: {
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
        },
      })
      .from(auditLogs)
      .innerJoin(users, eq(auditLogs.actorId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(limit + 1);

    return buildPaginatedResult(rows, limit);
  }
}
