import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNull,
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
import {
  auditLogs,
  comments,
  deliverableVersions,
  deliverables,
  notifications,
  projectMembers,
  users,
  type CommentRecord,
} from '../../database/schema';
import type { UserRole } from '../../database/schema/enums';
import {
  type NotificationStreamPayload,
  NotificationsStreamService,
} from '../notifications/notifications.stream.service';
import type {
  CreateCommentDto,
  ListCommentsQueryDto,
  UpdateCommentDto,
} from './dto/comments.dto';

export interface CommentDto {
  id: string;
  projectId: string;
  deliverableId: string;
  versionId: string | null;
  versionNumber: number | null;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  isSystemFeedback: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentThreadDto extends CommentDto {
  replies: CommentDto[];
}

const HTML_TAG_REGEX = /<[^>]*>/g;

export function sanitizeCommentBody(raw: string): string {
  const withoutTags = raw.replace(HTML_TAG_REGEX, '');
  const withoutControlChars = Array.from(withoutTags)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 9 || code === 10 || (code >= 32 && code !== 127);
    })
    .join('');
  return withoutControlChars.trim();
}

@Injectable()
export class CommentsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    @Optional()
    private readonly notificationsStreamService?: NotificationsStreamService,
  ) {}

  async listComments(
    deliverableId: string,
    query: ListCommentsQueryDto,
    actor: AuthUser,
  ): Promise<PaginatedResult<CommentThreadDto>> {
    const deliverable = await this.getAccessibleDeliverable(deliverableId, actor);
    const limit = query.limit ?? 20;

    let filterVersionId: string | null = null;
    if (query.versionId || query.versionNumber !== undefined) {
      const resolved = await this.resolveVersion(deliverable.id, {
        versionId: query.versionId,
        versionNumber: query.versionNumber,
      });
      filterVersionId = resolved.id;
    }

    const conditions: SQL[] = [
      eq(comments.deliverableId, deliverable.id),
      isNull(comments.parentId),
      isNull(comments.deletedAt),
    ];

    if (filterVersionId) {
      conditions.push(eq(comments.versionId, filterVersionId));
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCondition = or(
        gt(comments.createdAt, createdAt),
        and(eq(comments.createdAt, createdAt), gt(comments.id, id)),
      );
      if (cursorCondition) {
        conditions.push(cursorCondition);
      }
    }

    const topLevelRows = await this.db
      .select()
      .from(comments)
      .where(and(...conditions))
      .orderBy(asc(comments.createdAt), asc(comments.id))
      .limit(limit + 1);

    const paginated = buildPaginatedResult(topLevelRows, limit);
    if (paginated.data.length === 0) {
      return { data: [], meta: paginated.meta };
    }

    const parentIds = paginated.data.map((row) => row.id);
    const replyRows = await this.db
      .select()
      .from(comments)
      .where(
        and(
          inArray(comments.parentId, parentIds),
          isNull(comments.deletedAt),
        ),
      )
      .orderBy(asc(comments.createdAt), asc(comments.id));

    const allRows = [...paginated.data, ...replyRows];
    const enrichedMap = await this.enrichComments(allRows);

    const repliesByParent = new Map<string, CommentDto[]>();
    for (const reply of replyRows) {
      if (!reply.parentId) {
        continue;
      }
      const enriched = enrichedMap.get(reply.id);
      if (!enriched) {
        continue;
      }
      const list = repliesByParent.get(reply.parentId) ?? [];
      list.push(enriched);
      repliesByParent.set(reply.parentId, list);
    }

    const threads: CommentThreadDto[] = paginated.data
      .map((row) => {
        const dto = enrichedMap.get(row.id);
        if (!dto) {
          return null;
        }
        return {
          ...dto,
          replies: repliesByParent.get(row.id) ?? [],
        };
      })
      .filter((item): item is CommentThreadDto => item !== null);

    return {
      data: threads,
      meta: paginated.meta,
    };
  }

  async createComment(
    deliverableId: string,
    dto: CreateCommentDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<CommentDto> {
    const deliverable = await this.getAccessibleDeliverable(deliverableId, actor);

    if (deliverable.status === 'APPROVED') {
      throw new AppException(
        'DELIVERABLE_LOCKED',
        HttpStatus.CONFLICT,
        'Deliverable is approved and locked for modifications.',
        { deliverableId, currentStatus: deliverable.status },
      );
    }

    const sanitizedBody = sanitizeCommentBody(dto.body);
    if (sanitizedBody.length === 0) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Comment body cannot be empty.',
        { fields: { body: 'Comment body must contain valid text.' } },
      );
    }

    const targetVersion = await this.resolveVersion(deliverable.id, {
      versionId: dto.versionId,
      versionNumber: dto.versionNumber ?? deliverable.currentVersion,
    });

    if (dto.parentId) {
      const [parentComment] = await this.db
        .select({
          id: comments.id,
          deliverableId: comments.deliverableId,
          parentId: comments.parentId,
        })
        .from(comments)
        .where(and(eq(comments.id, dto.parentId), isNull(comments.deletedAt)))
        .limit(1);

      if (
        !parentComment ||
        parentComment.deliverableId !== deliverable.id ||
        parentComment.parentId !== null
      ) {
        throw new AppException(
          'VALIDATION_FAILED',
          HttpStatus.BAD_REQUEST,
          'Invalid parent comment for reply.',
          { fields: { parentId: 'Parent comment must be top-level in this deliverable.' } },
        );
      }
    }

    const commentId = crypto.randomUUID();
    const now = new Date();

    const { insertedComment, emittedNotifications } =
      await this.db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(comments)
          .values({
            id: commentId,
            projectId: deliverable.projectId,
            deliverableId: deliverable.id,
            versionId: targetVersion.id,
            parentId: dto.parentId ?? null,
            authorId: actor.id,
            body: sanitizedBody,
            isSystemFeedback: false,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        if (!inserted) {
          throw new Error('Failed to insert comment.');
        }

        await tx.insert(auditLogs).values({
          id: crypto.randomUUID(),
          projectId: deliverable.projectId,
          actorId: actor.id,
          action: 'COMMENT_ADDED',
          entityType: 'COMMENT',
          entityId: commentId,
          beforeState: null,
          afterState: {
            deliverableId: deliverable.id,
            versionId: targetVersion.id,
            versionNumber: targetVersion.versionNumber,
            parentId: dto.parentId ?? null,
          },
          ipAddress: ipAddress ?? null,
        });

        const members = await tx
          .select({
            userId: projectMembers.userId,
            projectRole: projectMembers.projectRole,
          })
          .from(projectMembers)
          .where(
            and(
              eq(projectMembers.projectId, deliverable.projectId),
              isNull(projectMembers.deletedAt),
            ),
          );

        const isVisibleToClient = deliverable.submittedToClientAt !== null;
        const recipientIds = new Set<string>();
        for (const member of members) {
          if (member.userId === actor.id) {
            continue;
          }
          if (member.projectRole === 'CLIENT' && !isVisibleToClient) {
            continue;
          }
          recipientIds.add(member.userId);
        }

        const notifRows: NotificationStreamPayload[] = Array.from(
          recipientIds,
        ).map((userId) => ({
          id: crypto.randomUUID(),
          userId,
          projectId: deliverable.projectId,
          type: 'COMMENT_ADDED',
          titleKey: 'notifications.COMMENT_ADDED',
          payload: {
            deliverableId: deliverable.id,
            deliverableCode: deliverable.code,
            deliverableTitle: deliverable.title,
            versionNumber: targetVersion.versionNumber,
            commentId,
          },
          isRead: false,
          readAt: null,
          createdAt: now,
        }));

        if (notifRows.length > 0) {
          await tx.insert(notifications).values(notifRows);
        }

        return {
          insertedComment: inserted,
          emittedNotifications: notifRows,
        };
      });

    if (emittedNotifications.length > 0) {
      this.notificationsStreamService?.emitMany(emittedNotifications);
    }

    const enrichedMap = await this.enrichComments([insertedComment]);
    const result = enrichedMap.get(insertedComment.id);
    if (!result) {
      throw new Error('Failed to load created comment.');
    }
    return result;
  }

  async updateComment(
    commentId: string,
    dto: UpdateCommentDto,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<CommentDto> {
    const [existing] = await this.db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Comment not found.',
      );
    }

    if (existing.authorId !== actor.id && actor.role !== 'SUPER_ADMIN') {
      throw new AppException(
        'FORBIDDEN_ROLE',
        HttpStatus.FORBIDDEN,
        'Only the author or Super Admin can edit this comment.',
      );
    }

    const deliverable = await this.getAccessibleDeliverable(
      existing.deliverableId,
      actor,
    );

    if (deliverable.status === 'APPROVED') {
      throw new AppException(
        'DELIVERABLE_LOCKED',
        HttpStatus.CONFLICT,
        'Deliverable is approved and locked for modifications.',
        { deliverableId: deliverable.id, currentStatus: deliverable.status },
      );
    }

    const sanitizedBody = sanitizeCommentBody(dto.body);
    if (sanitizedBody.length === 0) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Comment body cannot be empty.',
        { fields: { body: 'Comment body must contain valid text.' } },
      );
    }

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(comments)
        .set({
          body: sanitizedBody,
          updatedAt: new Date(),
        })
        .where(eq(comments.id, commentId))
        .returning();

      if (!row) {
        throw new Error('Failed to update comment.');
      }

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: existing.projectId,
        actorId: actor.id,
        action: 'COMMENT_UPDATED',
        entityType: 'COMMENT',
        entityId: commentId,
        beforeState: { body: existing.body },
        afterState: { body: sanitizedBody },
        ipAddress: ipAddress ?? null,
      });

      return row;
    });

    const enrichedMap = await this.enrichComments([updated]);
    const result = enrichedMap.get(updated.id);
    if (!result) {
      throw new Error('Failed to load updated comment.');
    }
    return result;
  }

  async deleteComment(
    commentId: string,
    actor: AuthUser,
    ipAddress?: string | null,
  ): Promise<{ deleted: true }> {
    const [existing] = await this.db
      .select()
      .from(comments)
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Comment not found.',
      );
    }

    if (existing.authorId !== actor.id && actor.role !== 'SUPER_ADMIN') {
      throw new AppException(
        'FORBIDDEN_ROLE',
        HttpStatus.FORBIDDEN,
        'Only the author or Super Admin can delete this comment.',
      );
    }

    const deliverable = await this.getAccessibleDeliverable(
      existing.deliverableId,
      actor,
    );

    if (deliverable.status === 'APPROVED') {
      throw new AppException(
        'DELIVERABLE_LOCKED',
        HttpStatus.CONFLICT,
        'Deliverable is approved and locked for modifications.',
        { deliverableId: deliverable.id, currentStatus: deliverable.status },
      );
    }

    await this.db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .update(comments)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          or(eq(comments.id, commentId), eq(comments.parentId, commentId)),
        );

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: existing.projectId,
        actorId: actor.id,
        action: 'COMMENT_DELETED',
        entityType: 'COMMENT',
        entityId: commentId,
        beforeState: { body: existing.body },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { deleted: true };
  }

  private async getAccessibleDeliverable(
    deliverableId: string,
    actor: AuthUser,
  ): Promise<typeof deliverables.$inferSelect> {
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

    if (actor.role === 'CLIENT' && deliverable.submittedToClientAt === null) {
      throw new AppException(
        'FORBIDDEN_DELIVERABLE_VISIBILITY',
        HttpStatus.FORBIDDEN,
        'Clients cannot access internal draft deliverables.',
      );
    }

    return deliverable;
  }

  private async resolveVersion(
    deliverableId: string,
    opts: { versionId?: string; versionNumber?: number },
  ): Promise<{ id: string; versionNumber: number }> {
    const conditions: SQL[] = [
      eq(deliverableVersions.deliverableId, deliverableId),
    ];

    if (opts.versionId) {
      conditions.push(eq(deliverableVersions.id, opts.versionId));
    } else if (opts.versionNumber !== undefined) {
      conditions.push(
        eq(deliverableVersions.versionNumber, opts.versionNumber),
      );
    }

    const [version] = await this.db
      .select({
        id: deliverableVersions.id,
        versionNumber: deliverableVersions.versionNumber,
      })
      .from(deliverableVersions)
      .where(and(...conditions))
      .limit(1);

    if (!version) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Deliverable version not found.',
      );
    }

    return version;
  }

  private async enrichComments(
    rows: CommentRecord[],
  ): Promise<Map<string, CommentDto>> {
    const result = new Map<string, CommentDto>();
    if (rows.length === 0) {
      return result;
    }

    const authorIds = Array.from(new Set(rows.map((r) => r.authorId)));
    const versionIds = Array.from(
      new Set(
        rows
          .map((r) => r.versionId)
          .filter((id): id is string => id !== null),
      ),
    );

    const [authorRows, versionRows] = await Promise.all([
      this.db
        .select({
          id: users.id,
          fullName: users.fullName,
          role: users.role,
        })
        .from(users)
        .where(inArray(users.id, authorIds)),
      versionIds.length > 0
        ? this.db
            .select({
              id: deliverableVersions.id,
              versionNumber: deliverableVersions.versionNumber,
            })
            .from(deliverableVersions)
            .where(inArray(deliverableVersions.id, versionIds))
        : Promise.resolve([]),
    ]);

    const authorMap = new Map(authorRows.map((a) => [a.id, a]));
    const versionMap = new Map(
      versionRows.map((v) => [v.id, v.versionNumber]),
    );

    for (const row of rows) {
      const author = authorMap.get(row.authorId);
      result.set(row.id, {
        id: row.id,
        projectId: row.projectId,
        deliverableId: row.deliverableId,
        versionId: row.versionId,
        versionNumber: row.versionId
          ? (versionMap.get(row.versionId) ?? null)
          : null,
        parentId: row.parentId,
        authorId: row.authorId,
        authorName: author?.fullName ?? 'Unknown User',
        authorRole: author?.role ?? 'MEMBER',
        body: row.body,
        isSystemFeedback: row.isSystemFeedback,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      });
    }

    return result;
  }
}
