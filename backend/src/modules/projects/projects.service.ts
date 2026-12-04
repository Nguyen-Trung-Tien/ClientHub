import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  type NotificationStreamPayload,
  NotificationsStreamService,
} from '../notifications/notifications.stream.service';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import {
  buildPaginatedResult,
  decodeCursor,
  type PaginatedResult,
} from '../../common/utils/cursor-pagination.util';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  auditLogs,
  deliverables,
  notifications,
  projectMembers,
  projects,
  users,
} from '../../database/schema';
import type {
  ProjectMemberRole,
  ProjectStatus,
  UserRole,
} from '../../database/schema/enums';
import type {
  AddProjectMemberDto,
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectDto,
} from './dto/projects.dto';

export interface ProjectSummaryDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  clientOrganization: string;
  status: ProjectStatus;
  startDate: Date | null;
  targetEndDate: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  memberCount: number;
  deliverableCount: number;
  approvedDeliverableCount: number;
  progressPercent: number;
}

export interface ProjectMemberDto {
  id: string;
  projectId: string;
  userId: string;
  projectRole: ProjectMemberRole;
  addedBy: string;
  createdAt: Date;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    avatarUrl: string | null;
  };
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    @Optional()
    private readonly notificationsStreamService?: NotificationsStreamService,
  ) {}

  async listProjects(
    query: ListProjectsQueryDto,
    actor: AuthUser,
  ): Promise<PaginatedResult<ProjectSummaryDto>> {
    const limit = query.limit ?? 20;
    const conditions: SQL[] = [isNull(projects.deletedAt)];

    if (query.status) {
      conditions.push(eq(projects.status, query.status));
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(projects.name, pattern),
        ilike(projects.code, pattern),
        ilike(projects.clientOrganization, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    if (actor.role !== 'SUPER_ADMIN') {
      const assignedProjects = this.db
        .select({ projectId: projectMembers.projectId })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.userId, actor.id),
            isNull(projectMembers.deletedAt),
          ),
        );
      conditions.push(inArray(projects.id, assignedProjects));
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCond = or(
        lt(projects.createdAt, createdAt),
        and(eq(projects.createdAt, createdAt), lt(projects.id, id)),
      );
      if (cursorCond) {
        conditions.push(cursorCond);
      }
    }

    const rows = await this.db
      .select()
      .from(projects)
      .where(and(...conditions))
      .orderBy(desc(projects.createdAt), desc(projects.id))
      .limit(limit + 1);

    const paginated = buildPaginatedResult(rows, limit);
    const enriched = await this.attachAggregates(paginated.data);

    return {
      data: enriched,
      meta: paginated.meta,
    };
  }

  async createProject(
    dto: CreateProjectDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<ProjectSummaryDto> {
    const normalizedCode = dto.code.trim().toUpperCase();

    const [existing] = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.code, normalizedCode), isNull(projects.deletedAt)))
      .limit(1);

    if (existing) {
      throw new AppException(
        'RESOURCE_CONFLICT',
        HttpStatus.CONFLICT,
        `Project code "${normalizedCode}" already exists.`,
      );
    }

    const created = await this.db.transaction(async (tx) => {
      const projectId = crypto.randomUUID();
      const [inserted] = await tx
        .insert(projects)
        .values({
          id: projectId,
          code: normalizedCode,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          clientOrganization: dto.clientOrganization.trim(),
          status: 'ACTIVE',
          startDate: dto.startDate ? new Date(dto.startDate) : null,
          targetEndDate: dto.targetEndDate ? new Date(dto.targetEndDate) : null,
          createdBy: actor.id,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to create project.');
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'PROJECT_CREATED',
        entityType: 'PROJECT',
        entityId: projectId,
        beforeState: null,
        afterState: {
          code: inserted.code,
          name: inserted.name,
          status: inserted.status,
        },
        ipAddress: ipAddress ?? null,
      });

      return inserted;
    });

    return {
      ...created,
      memberCount: 0,
      deliverableCount: 0,
      approvedDeliverableCount: 0,
      progressPercent: 0,
    };
  }

  async getProject(projectId: string): Promise<ProjectSummaryDto> {
    const [project] = await this.db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .limit(1);

    if (!project) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Project not found.',
      );
    }

    const [enriched] = await this.attachAggregates([project]);
    if (!enriched) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Project not found.',
      );
    }
    return enriched;
  }

  async updateProject(
    projectId: string,
    dto: UpdateProjectDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<ProjectSummaryDto> {
    const updated = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
        .limit(1);

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project not found.',
        );
      }

      const [next] = await tx
        .update(projects)
        .set({
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() ?? null }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.targetEndDate !== undefined
            ? {
                targetEndDate: dto.targetEndDate
                  ? new Date(dto.targetEndDate)
                  : null,
              }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId))
        .returning();

      if (!next) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project not found.',
        );
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'PROJECT_UPDATED',
        entityType: 'PROJECT',
        entityId: projectId,
        beforeState: {
          name: current.name,
          status: current.status,
          targetEndDate: current.targetEndDate,
        },
        afterState: {
          name: next.name,
          status: next.status,
          targetEndDate: next.targetEndDate,
        },
        ipAddress: ipAddress ?? null,
      });

      return next;
    });

    const [enriched] = await this.attachAggregates([updated]);
    return enriched!;
  }

  async deleteProject(
    projectId: string,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ deleted: true }> {
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
        .limit(1);

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project not found.',
        );
      }

      await tx
        .update(projects)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(projects.id, projectId));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'PROJECT_DELETED',
        entityType: 'PROJECT',
        entityId: projectId,
        beforeState: { code: current.code, status: current.status },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { deleted: true };
  }

  async listMembers(projectId: string): Promise<ProjectMemberDto[]> {
    const [project] = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
      .limit(1);

    if (!project) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Project not found.',
      );
    }

    const rows = await this.db
      .select({
        id: projectMembers.id,
        projectId: projectMembers.projectId,
        userId: projectMembers.userId,
        projectRole: projectMembers.projectRole,
        addedBy: projectMembers.addedBy,
        createdAt: projectMembers.createdAt,
        user: {
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(
        and(
          eq(projectMembers.projectId, projectId),
          isNull(projectMembers.deletedAt),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(desc(projectMembers.createdAt));

    return rows;
  }

  async addMember(
    projectId: string,
    dto: AddProjectMemberDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<ProjectMemberDto> {
    return this.db.transaction(async (tx) => {
      const [project] = await tx
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
        .limit(1);

      if (!project) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project not found.',
        );
      }

      const [targetUser] = await tx
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          avatarUrl: users.avatarUrl,
        })
        .from(users)
        .where(and(eq(users.id, dto.userId), isNull(users.deletedAt)))
        .limit(1);

      if (!targetUser) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'User not found.',
        );
      }

      const [existing] = await tx
        .select({ id: projectMembers.id })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, projectId),
            eq(projectMembers.userId, dto.userId),
            isNull(projectMembers.deletedAt),
          ),
        )
        .limit(1);

      if (existing) {
        throw new AppException(
          'RESOURCE_CONFLICT',
          HttpStatus.CONFLICT,
          'User is already a member of this project.',
        );
      }

      const memberId = crypto.randomUUID();
      const [inserted] = await tx
        .insert(projectMembers)
        .values({
          id: memberId,
          projectId,
          userId: dto.userId,
          projectRole: dto.projectRole,
          addedBy: actor.id,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to add project member.');
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'MEMBER_ADDED',
        entityType: 'PROJECT',
        entityId: projectId,
        beforeState: null,
        afterState: {
          userId: dto.userId,
          projectRole: dto.projectRole,
        },
        ipAddress: ipAddress ?? null,
      });

      const notificationRow: NotificationStreamPayload = {
        id: crypto.randomUUID(),
        userId: dto.userId,
        projectId,
        type: 'MEMBER_ADDED',
        titleKey: 'notifications.MEMBER_ADDED',
        payload: {
          projectId,
          projectName: project.name,
          projectRole: dto.projectRole,
        },
        isRead: false,
        readAt: null,
        createdAt: new Date(),
      };

      await tx.insert(notifications).values(notificationRow);

      return {
        member: {
          id: inserted.id,
          projectId: inserted.projectId,
          userId: inserted.userId,
          projectRole: inserted.projectRole,
          addedBy: inserted.addedBy,
          createdAt: inserted.createdAt,
          user: targetUser,
        },
        notificationRow,
      };
    }).then((result) => {
      this.notificationsStreamService?.emitNotification(result.notificationRow);
      return result.member;
    });
  }

  async removeMember(
    projectId: string,
    userId: string,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ removed: true }> {
    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, projectId),
            eq(projectMembers.userId, userId),
            isNull(projectMembers.deletedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Project member not found.',
        );
      }

      await tx
        .update(projectMembers)
        .set({ deletedAt: new Date() })
        .where(eq(projectMembers.id, existing.id));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'MEMBER_REMOVED',
        entityType: 'PROJECT',
        entityId: projectId,
        beforeState: {
          userId: existing.userId,
          projectRole: existing.projectRole,
        },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { removed: true };
  }

  private async attachAggregates(
    items: (typeof projects.$inferSelect)[],
  ): Promise<ProjectSummaryDto[]> {
    if (items.length === 0) {
      return [];
    }

    const projectIds = items.map((item) => item.id);

    const [memberStats, deliverableStats] = await Promise.all([
      this.db
        .select({
          projectId: projectMembers.projectId,
          count: sql<number>`count(*)::int`,
        })
        .from(projectMembers)
        .where(
          and(
            inArray(projectMembers.projectId, projectIds),
            isNull(projectMembers.deletedAt),
          ),
        )
        .groupBy(projectMembers.projectId),
      this.db
        .select({
          projectId: deliverables.projectId,
          total: sql<number>`count(*)::int`,
          approved: sql<number>`count(*) filter (where ${deliverables.status} = 'APPROVED')::int`,
        })
        .from(deliverables)
        .where(
          and(
            inArray(deliverables.projectId, projectIds),
            isNull(deliverables.deletedAt),
          ),
        )
        .groupBy(deliverables.projectId),
    ]);

    const memberMap = new Map(
      memberStats.map((row) => [row.projectId, row.count]),
    );
    const deliverableMap = new Map(
      deliverableStats.map((row) => [
        row.projectId,
        { total: row.total, approved: row.approved },
      ]),
    );

    return items.map((project) => {
      const memberCount = memberMap.get(project.id) ?? 0;
      const stats = deliverableMap.get(project.id) ?? { total: 0, approved: 0 };
      const progressPercent =
        stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;

      return {
        ...project,
        memberCount,
        deliverableCount: stats.total,
        approvedDeliverableCount: stats.approved,
        progressPercent,
      };
    });
  }
}
