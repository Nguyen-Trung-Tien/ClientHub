import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  auditLogs,
  deliverables,
  milestones,
  projects,
} from '../../database/schema';
import type { MilestoneStatus } from '../../database/schema/enums';
import type {
  CreateMilestoneDto,
  UpdateMilestoneDto,
} from './dto/milestones.dto';

export interface MilestoneDeliverableStats {
  total: number;
  approved: number;
  inReview: number;
  draft: number;
  changesRequested: number;
  progressPercent: number;
}

export interface MilestoneDto {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: MilestoneStatus;
  sortOrder: number;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deliverableStats: MilestoneDeliverableStats;
}

@Injectable()
export class MilestonesService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async listByProject(projectId: string): Promise<MilestoneDto[]> {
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
      .select()
      .from(milestones)
      .where(
        and(eq(milestones.projectId, projectId), isNull(milestones.deletedAt)),
      )
      .orderBy(asc(milestones.sortOrder), asc(milestones.createdAt));

    return this.attachStats(rows);
  }

  async createMilestone(
    projectId: string,
    dto: CreateMilestoneDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<MilestoneDto> {
    const created = await this.db.transaction(async (tx) => {
      const [project] = await tx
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

      const milestoneId = crypto.randomUUID();
      const [inserted] = await tx
        .insert(milestones)
        .values({
          id: milestoneId,
          projectId,
          title: dto.title.trim(),
          description: dto.description?.trim() ?? null,
          status: 'PLANNED',
          sortOrder: dto.sortOrder ?? 0,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        })
        .returning();

      if (!inserted) {
        throw new Error('Failed to create milestone.');
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'MILESTONE_CREATED',
        entityType: 'MILESTONE',
        entityId: milestoneId,
        beforeState: null,
        afterState: {
          title: inserted.title,
          sortOrder: inserted.sortOrder,
          status: inserted.status,
        },
        ipAddress: ipAddress ?? null,
      });

      return inserted;
    });

    return {
      ...created,
      deliverableStats: {
        total: 0,
        approved: 0,
        inReview: 0,
        draft: 0,
        changesRequested: 0,
        progressPercent: 0,
      },
    };
  }

  async updateMilestone(
    milestoneId: string,
    dto: UpdateMilestoneDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<MilestoneDto> {
    const updated = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(milestones)
        .where(
          and(eq(milestones.id, milestoneId), isNull(milestones.deletedAt)),
        )
        .limit(1);

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Milestone not found.',
        );
      }

      const [next] = await tx
        .update(milestones)
        .set({
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() ?? null }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(milestones.id, milestoneId))
        .returning();

      if (!next) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Milestone not found.',
        );
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: current.projectId,
        actorId: actor.id,
        action: 'MILESTONE_UPDATED',
        entityType: 'MILESTONE',
        entityId: milestoneId,
        beforeState: {
          title: current.title,
          status: current.status,
          sortOrder: current.sortOrder,
        },
        afterState: {
          title: next.title,
          status: next.status,
          sortOrder: next.sortOrder,
        },
        ipAddress: ipAddress ?? null,
      });

      return next;
    });

    const [enriched] = await this.attachStats([updated]);
    return enriched!;
  }

  async deleteMilestone(
    milestoneId: string,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ deleted: true }> {
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(milestones)
        .where(
          and(eq(milestones.id, milestoneId), isNull(milestones.deletedAt)),
        )
        .limit(1);

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Milestone not found.',
        );
      }

      await tx
        .update(milestones)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(milestones.id, milestoneId));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: current.projectId,
        actorId: actor.id,
        action: 'MILESTONE_DELETED',
        entityType: 'MILESTONE',
        entityId: milestoneId,
        beforeState: { title: current.title, status: current.status },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { deleted: true };
  }

  private async attachStats(
    rows: (typeof milestones.$inferSelect)[],
  ): Promise<MilestoneDto[]> {
    if (rows.length === 0) {
      return [];
    }

    const milestoneIds = rows.map((m) => m.id);

    const statsRows = await this.db
      .select({
        milestoneId: deliverables.milestoneId,
        total: sql<number>`count(*)::int`,
        approved: sql<number>`count(*) filter (where ${deliverables.status} = 'APPROVED')::int`,
        inReview: sql<number>`count(*) filter (where ${deliverables.status} in ('INTERNAL_REVIEW', 'CLIENT_REVIEW'))::int`,
        draft: sql<number>`count(*) filter (where ${deliverables.status} = 'DRAFT')::int`,
        changesRequested: sql<number>`count(*) filter (where ${deliverables.status} = 'CHANGES_REQUESTED')::int`,
      })
      .from(deliverables)
      .where(
        and(
          inArray(deliverables.milestoneId, milestoneIds),
          isNull(deliverables.deletedAt),
        ),
      )
      .groupBy(deliverables.milestoneId);

    const statsMap = new Map(
      statsRows
        .filter((r) => r.milestoneId !== null)
        .map((r) => [r.milestoneId!, r]),
    );

    return rows.map((m) => {
      const s = statsMap.get(m.id);
      const total = s?.total ?? 0;
      const approved = s?.approved ?? 0;
      const progressPercent =
        total > 0 ? Math.round((approved / total) * 100) : 0;

      return {
        ...m,
        deliverableStats: {
          total,
          approved,
          inReview: s?.inReview ?? 0,
          draft: s?.draft ?? 0,
          changesRequested: s?.changesRequested ?? 0,
          progressPercent,
        },
      };
    });
  }
}
