import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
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
  comments,
  deliverableAttachments,
  deliverableVersions,
  deliverables,
  milestones,
  notifications,
  projectMembers,
  projects,
  users,
} from '../../database/schema';
import type {
  DeliverableStatus,
  NotificationType,
  ProjectMemberRole,
  UserRole,
} from '../../database/schema/enums';
import type {
  CreateDeliverableDto,
  ListDeliverablesQueryDto,
  TransitionDeliverableDto,
  UpdateDeliverableDto,
} from './dto/deliverables.dto';

interface TransitionRule {
  allowedRoles: readonly UserRole[];
  requiresReason: boolean;
  auditAction: string;
}

type TransitionKey = `${DeliverableStatus}->${DeliverableStatus}`;

const TRANSITION_RULES: Partial<Record<TransitionKey, TransitionRule>> = {
  'DRAFT->INTERNAL_REVIEW': {
    allowedRoles: ['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER'],
    requiresReason: false,
    auditAction: 'DELIVERABLE_SUBMITTED_INTERNAL',
  },
  'INTERNAL_REVIEW->DRAFT': {
    allowedRoles: ['SUPER_ADMIN', 'PROJECT_MANAGER'],
    requiresReason: true,
    auditAction: 'DELIVERABLE_REJECTED_INTERNAL',
  },
  'INTERNAL_REVIEW->CLIENT_REVIEW': {
    allowedRoles: ['SUPER_ADMIN', 'PROJECT_MANAGER'],
    requiresReason: false,
    auditAction: 'DELIVERABLE_PUBLISHED_CLIENT',
  },
  'CLIENT_REVIEW->APPROVED': {
    allowedRoles: ['CLIENT', 'SUPER_ADMIN'],
    requiresReason: false,
    auditAction: 'DELIVERABLE_APPROVED',
  },
  'CLIENT_REVIEW->CHANGES_REQUESTED': {
    allowedRoles: ['CLIENT', 'SUPER_ADMIN'],
    requiresReason: true,
    auditAction: 'DELIVERABLE_CHANGES_REQUESTED',
  },
  'CHANGES_REQUESTED->DRAFT': {
    allowedRoles: ['SUPER_ADMIN', 'PROJECT_MANAGER', 'MEMBER'],
    requiresReason: false,
    auditAction: 'DELIVERABLE_VERSION_CREATED',
  },
};

export interface DeliverableSummaryDto {
  id: string;
  projectId: string;
  milestoneId: string | null;
  milestoneTitle: string | null;
  code: string;
  title: string;
  description: string | null;
  status: DeliverableStatus;
  currentVersion: number;
  createdBy: string;
  assignedTo: string | null;
  assigneeName: string | null;
  submittedToClientAt: Date | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  dueDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DeliverableDetailDto extends DeliverableSummaryDto {
  versions: (typeof deliverableVersions.$inferSelect)[];
  attachments: {
    id: string;
    versionId: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    uploadedBy: string;
    createdAt: Date;
  }[];
}

@Injectable()
export class DeliverablesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    @Optional()
    private readonly notificationsStreamService?: NotificationsStreamService,
  ) {}

  async listDeliverables(
    projectId: string,
    query: ListDeliverablesQueryDto,
    actor: AuthUser,
  ): Promise<PaginatedResult<DeliverableSummaryDto>> {
    const limit = query.limit ?? 20;
    const conditions: SQL[] = [
      eq(deliverables.projectId, projectId),
      isNull(deliverables.deletedAt),
    ];

    if (actor.role === 'CLIENT') {
      conditions.push(isNotNull(deliverables.submittedToClientAt));
    }

    if (query.status) {
      conditions.push(eq(deliverables.status, query.status));
    }

    if (query.milestoneId) {
      conditions.push(eq(deliverables.milestoneId, query.milestoneId));
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(deliverables.title, pattern),
        ilike(deliverables.code, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCond = or(
        lt(deliverables.createdAt, createdAt),
        and(eq(deliverables.createdAt, createdAt), lt(deliverables.id, id)),
      );
      if (cursorCond) {
        conditions.push(cursorCond);
      }
    }

    const rows = await this.db
      .select()
      .from(deliverables)
      .where(and(...conditions))
      .orderBy(desc(deliverables.createdAt), desc(deliverables.id))
      .limit(limit + 1);

    const paginated = buildPaginatedResult(rows, limit);
    const enriched = await this.attachSummaryRelations(paginated.data);

    return {
      data: enriched,
      meta: paginated.meta,
    };
  }

  async getDeliverable(
    deliverableId: string,
    actor: AuthUser,
  ): Promise<DeliverableDetailDto> {
    const [deliverable] = await this.db
      .select()
      .from(deliverables)
      .where(
        and(eq(deliverables.id, deliverableId), isNull(deliverables.deletedAt)),
      )
      .limit(1);

    if (!deliverable) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Deliverable not found.',
      );
    }

    if (
      actor.role === 'CLIENT' &&
      deliverable.submittedToClientAt === null &&
      (deliverable.status === 'DRAFT' ||
        deliverable.status === 'INTERNAL_REVIEW')
    ) {
      throw new AppException(
        'FORBIDDEN_DELIVERABLE_VISIBILITY',
        HttpStatus.FORBIDDEN,
        'Clients cannot view internal draft deliverables.',
      );
    }

    const [summaries, versions, attachments] = await Promise.all([
      this.attachSummaryRelations([deliverable]),
      this.db
        .select()
        .from(deliverableVersions)
        .where(eq(deliverableVersions.deliverableId, deliverableId))
        .orderBy(desc(deliverableVersions.versionNumber)),
      this.db
        .select({
          id: deliverableAttachments.id,
          versionId: deliverableAttachments.versionId,
          originalFilename: deliverableAttachments.originalFilename,
          mimeType: deliverableAttachments.mimeType,
          sizeBytes: deliverableAttachments.sizeBytes,
          uploadedBy: deliverableAttachments.uploadedBy,
          createdAt: deliverableAttachments.createdAt,
        })
        .from(deliverableAttachments)
        .where(
          and(
            eq(deliverableAttachments.deliverableId, deliverableId),
            isNull(deliverableAttachments.deletedAt),
          ),
        )
        .orderBy(desc(deliverableAttachments.createdAt)),
    ]);

    return {
      ...summaries[0]!,
      versions,
      attachments,
    };
  }

  async createDeliverable(
    projectId: string,
    dto: CreateDeliverableDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<DeliverableDetailDto> {
    const deliverableId = await this.db.transaction(async (tx) => {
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

      if (dto.milestoneId) {
        const [milestone] = await tx
          .select({ id: milestones.id })
          .from(milestones)
          .where(
            and(
              eq(milestones.id, dto.milestoneId),
              eq(milestones.projectId, projectId),
              isNull(milestones.deletedAt),
            ),
          )
          .limit(1);

        if (!milestone) {
          throw new AppException(
            'RESOURCE_NOT_FOUND',
            HttpStatus.NOT_FOUND,
            'Milestone not found in this project.',
          );
        }
      }

      if (dto.assignedTo) {
        const [assignee] = await tx
          .select({ id: projectMembers.id })
          .from(projectMembers)
          .where(
            and(
              eq(projectMembers.projectId, projectId),
              eq(projectMembers.userId, dto.assignedTo),
              isNull(projectMembers.deletedAt),
            ),
          )
          .limit(1);

        if (!assignee) {
          throw new AppException(
            'VALIDATION_FAILED',
            HttpStatus.BAD_REQUEST,
            'Assignee must be an active member of the project.',
          );
        }
      }

      const [countRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(deliverables)
        .where(eq(deliverables.projectId, projectId));

      const nextSeq = (countRow?.count ?? 0) + 1;
      const code = `DLV-${String(nextSeq).padStart(3, '0')}`;
      const newId = crypto.randomUUID();
      const versionId = crypto.randomUUID();

      await tx.insert(deliverables).values({
        id: newId,
        projectId,
        milestoneId: dto.milestoneId ?? null,
        code,
        title: dto.title.trim(),
        description: dto.description?.trim() ?? null,
        status: 'DRAFT',
        currentVersion: 1,
        createdBy: actor.id,
        assignedTo: dto.assignedTo ?? null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      });

      await tx.insert(deliverableVersions).values({
        id: versionId,
        deliverableId: newId,
        versionNumber: 1,
        releaseNotes: dto.releaseNotes?.trim() ?? null,
        createdBy: actor.id,
      });

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId,
        actorId: actor.id,
        action: 'DELIVERABLE_CREATED',
        entityType: 'DELIVERABLE',
        entityId: newId,
        beforeState: null,
        afterState: {
          code,
          title: dto.title.trim(),
          status: 'DRAFT',
          currentVersion: 1,
        },
        ipAddress: ipAddress ?? null,
      });

      return newId;
    });

    return this.getDeliverable(deliverableId, actor);
  }

  async updateDeliverable(
    deliverableId: string,
    dto: UpdateDeliverableDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<DeliverableDetailDto> {
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(deliverables)
        .where(
          and(
            eq(deliverables.id, deliverableId),
            isNull(deliverables.deletedAt),
          ),
        )
        .for('update');

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Deliverable not found.',
        );
      }

      if (current.status === 'APPROVED') {
        throw new AppException(
          'DELIVERABLE_LOCKED',
          HttpStatus.CONFLICT,
          'Deliverable is approved and locked for modifications.',
          { deliverableId, currentStatus: current.status },
        );
      }

      if (current.status !== 'DRAFT') {
        throw new AppException(
          'DELIVERABLE_INVALID_TRANSITION',
          HttpStatus.CONFLICT,
          `Deliverable can only be edited in DRAFT status (current: ${current.status}).`,
          { deliverableId, currentStatus: current.status },
        );
      }

      const [next] = await tx
        .update(deliverables)
        .set({
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() ?? null }
            : {}),
          ...(dto.milestoneId !== undefined
            ? { milestoneId: dto.milestoneId }
            : {}),
          ...(dto.assignedTo !== undefined
            ? { assignedTo: dto.assignedTo }
            : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(deliverables.id, deliverableId))
        .returning();

      if (!next) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Deliverable not found.',
        );
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: current.projectId,
        actorId: actor.id,
        action: 'DELIVERABLE_UPDATED',
        entityType: 'DELIVERABLE',
        entityId: deliverableId,
        beforeState: {
          title: current.title,
          milestoneId: current.milestoneId,
          assignedTo: current.assignedTo,
        },
        afterState: {
          title: next.title,
          milestoneId: next.milestoneId,
          assignedTo: next.assignedTo,
        },
        ipAddress: ipAddress ?? null,
      });
    });

    return this.getDeliverable(deliverableId, actor);
  }

  async transition(
    deliverableId: string,
    dto: TransitionDeliverableDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<DeliverableDetailDto> {
    const emittedNotifications = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(deliverables)
        .where(
          and(
            eq(deliverables.id, deliverableId),
            isNull(deliverables.deletedAt),
          ),
        )
        .for('update');

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Deliverable not found.',
        );
      }

      if (current.status === 'APPROVED') {
        throw new AppException(
          'DELIVERABLE_LOCKED',
          HttpStatus.CONFLICT,
          'Deliverable is approved and locked for modifications.',
          { deliverableId, currentStatus: current.status },
        );
      }

      const key: TransitionKey = `${current.status}->${dto.targetStatus}`;
      const rule = TRANSITION_RULES[key];

      if (!rule) {
        throw new AppException(
          'DELIVERABLE_INVALID_TRANSITION',
          HttpStatus.CONFLICT,
          `Invalid state transition from ${current.status} to ${dto.targetStatus}.`,
          {
            deliverableId,
            currentStatus: current.status,
            targetStatus: dto.targetStatus,
          },
        );
      }

      if (!rule.allowedRoles.includes(actor.role)) {
        throw new AppException(
          'FORBIDDEN_ROLE',
          HttpStatus.FORBIDDEN,
          `Role ${actor.role} cannot transition deliverable from ${current.status} to ${dto.targetStatus}.`,
        );
      }

      if (rule.requiresReason) {
        const trimmedReason = dto.reason?.trim() ?? '';
        if (trimmedReason.length < 10) {
          throw new AppException(
            'VALIDATION_FAILED',
            HttpStatus.BAD_REQUEST,
            'A reason of at least 10 characters is required for this transition.',
            { fields: ['reason'] },
          );
        }
      }

      const [currentVersionRow] = await tx
        .select()
        .from(deliverableVersions)
        .where(
          and(
            eq(deliverableVersions.deliverableId, deliverableId),
            eq(deliverableVersions.versionNumber, current.currentVersion),
          ),
        )
        .limit(1);

      const now = new Date();
      let nextVersionNumber = current.currentVersion;
      const updatePayload: Partial<typeof deliverables.$inferInsert> = {
        status: dto.targetStatus,
        updatedAt: now,
      };

      if (key === 'DRAFT->INTERNAL_REVIEW') {
        const effectiveReleaseNotes =
          dto.releaseNotes?.trim() ??
          currentVersionRow?.releaseNotes?.trim() ??
          '';

        if (dto.releaseNotes !== undefined && currentVersionRow) {
          await tx
            .update(deliverableVersions)
            .set({ releaseNotes: dto.releaseNotes.trim() || null })
            .where(eq(deliverableVersions.id, currentVersionRow.id));
        }

        const [attachmentCount] = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(deliverableAttachments)
          .where(
            and(
              eq(deliverableAttachments.deliverableId, deliverableId),
              currentVersionRow
                ? eq(deliverableAttachments.versionId, currentVersionRow.id)
                : sql`true`,
              isNull(deliverableAttachments.deletedAt),
            ),
          );

        if ((attachmentCount?.count ?? 0) === 0 && !effectiveReleaseNotes) {
          throw new AppException(
            'DELIVERABLE_EMPTY_CONTENT',
            HttpStatus.BAD_REQUEST,
            'At least one attachment or non-empty releaseNotes is required before submitting for review.',
          );
        }
      }

      if (key === 'INTERNAL_REVIEW->CLIENT_REVIEW') {
        updatePayload.submittedToClientAt = now;
        if (dto.releaseNotes !== undefined && currentVersionRow) {
          await tx
            .update(deliverableVersions)
            .set({ releaseNotes: dto.releaseNotes.trim() || null })
            .where(eq(deliverableVersions.id, currentVersionRow.id));
        }
      }

      if (key === 'CLIENT_REVIEW->APPROVED') {
        updatePayload.approvedAt = now;
        updatePayload.approvedBy = actor.id;
      }

      if (key === 'CLIENT_REVIEW->CHANGES_REQUESTED' && currentVersionRow) {
        const feedback = dto.reason!.trim();
        await tx
          .update(deliverableVersions)
          .set({ clientFeedback: feedback })
          .where(eq(deliverableVersions.id, currentVersionRow.id));

        await tx.insert(comments).values({
          id: crypto.randomUUID(),
          projectId: current.projectId,
          deliverableId,
          versionId: currentVersionRow.id,
          authorId: actor.id,
          body: feedback,
          isSystemFeedback: true,
        });
      }

      if (key === 'CHANGES_REQUESTED->DRAFT') {
        nextVersionNumber = current.currentVersion + 1;
        updatePayload.currentVersion = nextVersionNumber;

        await tx.insert(deliverableVersions).values({
          id: crypto.randomUUID(),
          deliverableId,
          versionNumber: nextVersionNumber,
          releaseNotes: dto.releaseNotes?.trim() ?? null,
          createdBy: actor.id,
        });
      }

      await tx
        .update(deliverables)
        .set(updatePayload)
        .where(eq(deliverables.id, deliverableId));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: current.projectId,
        actorId: actor.id,
        action: rule.auditAction,
        entityType: 'DELIVERABLE',
        entityId: deliverableId,
        beforeState: {
          status: current.status,
          currentVersion: current.currentVersion,
        },
        afterState: {
          status: dto.targetStatus,
          currentVersion: nextVersionNumber,
          ...(dto.reason ? { reason: dto.reason.trim() } : {}),
          ...(dto.approvalNote
            ? { approvalNote: dto.approvalNote.trim() }
            : {}),
        },
        ipAddress: ipAddress ?? null,
      });

      return this.insertTransitionNotifications(tx, {
        key,
        deliverable: current,
        actor,
        nextVersionNumber,
      });
    });

    if (emittedNotifications.length > 0) {
      this.notificationsStreamService?.emitMany(emittedNotifications);
    }

    return this.getDeliverable(deliverableId, actor);
  }

  async deleteDeliverable(
    deliverableId: string,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ deleted: true }> {
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(deliverables)
        .where(
          and(
            eq(deliverables.id, deliverableId),
            isNull(deliverables.deletedAt),
          ),
        )
        .for('update');

      if (!current) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Deliverable not found.',
        );
      }

      if (current.status === 'APPROVED') {
        throw new AppException(
          'DELIVERABLE_LOCKED',
          HttpStatus.CONFLICT,
          'Approved deliverables cannot be deleted.',
          { deliverableId, currentStatus: current.status },
        );
      }

      await tx
        .update(deliverables)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(deliverables.id, deliverableId));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: current.projectId,
        actorId: actor.id,
        action: 'DELIVERABLE_DELETED',
        entityType: 'DELIVERABLE',
        entityId: deliverableId,
        beforeState: {
          code: current.code,
          status: current.status,
          currentVersion: current.currentVersion,
        },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { deleted: true };
  }

  private async insertTransitionNotifications(
    tx: Parameters<Parameters<DrizzleDB['transaction']>[0]>[0],
    params: {
      key: TransitionKey;
      deliverable: typeof deliverables.$inferSelect;
      actor: AuthUser;
      nextVersionNumber: number;
    },
  ): Promise<NotificationStreamPayload[]> {
    const { key, deliverable, actor, nextVersionNumber } = params;

    let targetRoles: ProjectMemberRole[] = [];
    let directUserIds: string[] = [];
    let type: NotificationType = 'DELIVERABLE_SUBMITTED';
    let titleKey = 'notifications.DELIVERABLE_SUBMITTED';

    switch (key) {
      case 'DRAFT->INTERNAL_REVIEW':
        targetRoles = ['PROJECT_MANAGER'];
        type = 'DELIVERABLE_SUBMITTED';
        titleKey = 'notifications.DELIVERABLE_SUBMITTED_INTERNAL';
        break;
      case 'INTERNAL_REVIEW->DRAFT':
        directUserIds = [deliverable.createdBy];
        if (deliverable.assignedTo) {
          directUserIds.push(deliverable.assignedTo);
        }
        type = 'CHANGES_REQUESTED';
        titleKey = 'notifications.DELIVERABLE_REJECTED_INTERNAL';
        break;
      case 'INTERNAL_REVIEW->CLIENT_REVIEW':
        targetRoles = ['CLIENT'];
        type = 'DELIVERABLE_SUBMITTED';
        titleKey = 'notifications.DELIVERABLE_SUBMITTED';
        break;
      case 'CLIENT_REVIEW->APPROVED':
        targetRoles = ['PROJECT_MANAGER', 'MEMBER'];
        type = 'DELIVERABLE_APPROVED';
        titleKey = 'notifications.DELIVERABLE_APPROVED';
        break;
      case 'CLIENT_REVIEW->CHANGES_REQUESTED':
        targetRoles = ['PROJECT_MANAGER', 'MEMBER'];
        type = 'CHANGES_REQUESTED';
        titleKey = 'notifications.CHANGES_REQUESTED';
        break;
      case 'CHANGES_REQUESTED->DRAFT':
        targetRoles = ['PROJECT_MANAGER'];
        type = 'DELIVERABLE_SUBMITTED';
        titleKey = 'notifications.DELIVERABLE_VERSION_CREATED';
        break;
    }

    const recipientSet = new Set<string>(directUserIds);

    if (targetRoles.length > 0) {
      const members = await tx
        .select({ userId: projectMembers.userId })
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, deliverable.projectId),
            inArray(projectMembers.projectRole, targetRoles),
            isNull(projectMembers.deletedAt),
          ),
        );
      for (const m of members) {
        recipientSet.add(m.userId);
      }
    }

    recipientSet.delete(actor.id);

    if (recipientSet.size === 0) {
      return [];
    }

    const now = new Date();
    const rows: NotificationStreamPayload[] = Array.from(recipientSet).map(
      (userId) => ({
        id: crypto.randomUUID(),
        userId,
        projectId: deliverable.projectId,
        type,
        titleKey,
        payload: {
          deliverableId: deliverable.id,
          deliverableCode: deliverable.code,
          deliverableTitle: deliverable.title,
          versionNumber: nextVersionNumber,
        },
        isRead: false,
        readAt: null,
        createdAt: now,
      }),
    );

    await tx.insert(notifications).values(rows);
    return rows;
  }

  private async attachSummaryRelations(
    rows: (typeof deliverables.$inferSelect)[],
  ): Promise<DeliverableSummaryDto[]> {
    if (rows.length === 0) {
      return [];
    }

    const milestoneIds = Array.from(
      new Set(
        rows
          .map((r) => r.milestoneId)
          .filter((id): id is string => id !== null),
      ),
    );
    const assigneeIds = Array.from(
      new Set(
        rows
          .map((r) => r.assignedTo)
          .filter((id): id is string => id !== null),
      ),
    );

    const [milestoneRows, userRows] = await Promise.all([
      milestoneIds.length > 0
        ? this.db
            .select({ id: milestones.id, title: milestones.title })
            .from(milestones)
            .where(inArray(milestones.id, milestoneIds))
        : Promise.resolve([]),
      assigneeIds.length > 0
        ? this.db
            .select({ id: users.id, fullName: users.fullName })
            .from(users)
            .where(inArray(users.id, assigneeIds))
        : Promise.resolve([]),
    ]);

    const milestoneMap = new Map(milestoneRows.map((m) => [m.id, m.title]));
    const userMap = new Map(userRows.map((u) => [u.id, u.fullName]));

    return rows.map((d) => ({
      id: d.id,
      projectId: d.projectId,
      milestoneId: d.milestoneId,
      milestoneTitle: d.milestoneId
        ? (milestoneMap.get(d.milestoneId) ?? null)
        : null,
      code: d.code,
      title: d.title,
      description: d.description,
      status: d.status,
      currentVersion: d.currentVersion,
      createdBy: d.createdBy,
      assignedTo: d.assignedTo,
      assigneeName: d.assignedTo ? (userMap.get(d.assignedTo) ?? null) : null,
      submittedToClientAt: d.submittedToClientAt,
      approvedAt: d.approvedAt,
      approvedBy: d.approvedBy,
      dueDate: d.dueDate,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
  }
}
