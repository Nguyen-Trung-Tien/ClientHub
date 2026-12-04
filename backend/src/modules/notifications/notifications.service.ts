import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, lt, or, sql, type SQL } from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import {
  buildPaginatedResult,
  decodeCursor,
  type CursorMeta,
} from '../../common/utils/cursor-pagination.util';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import { notifications, type NotificationRecord } from '../../database/schema';
import type { ListNotificationsQueryDto } from './dto/notifications.dto';

export interface NotificationsListMeta extends CursorMeta {
  unreadCount: number;
}

export interface NotificationsPaginatedResult {
  data: NotificationRecord[];
  meta: NotificationsListMeta;
}

@Injectable()
export class NotificationsService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async listNotifications(
    user: AuthUser,
    query: ListNotificationsQueryDto,
  ): Promise<NotificationsPaginatedResult> {
    const limit = query.limit ?? 20;
    const conditions: SQL[] = [eq(notifications.userId, user.id)];

    if (query.unreadOnly) {
      conditions.push(eq(notifications.isRead, false));
    }

    if (query.cursor) {
      const { createdAt, id } = decodeCursor(query.cursor);
      const cursorCondition = or(
        lt(notifications.createdAt, createdAt),
        and(eq(notifications.createdAt, createdAt), lt(notifications.id, id)),
      );
      if (cursorCondition) {
        conditions.push(cursorCondition);
      }
    }

    const [rows, unreadResult] = await Promise.all([
      this.db
        .select()
        .from(notifications)
        .where(and(...conditions))
        .orderBy(desc(notifications.createdAt), desc(notifications.id))
        .limit(limit + 1),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, user.id),
            eq(notifications.isRead, false),
          ),
        ),
    ]);

    const paginated = buildPaginatedResult(rows, limit);
    const unreadCount = unreadResult[0]?.count ?? 0;

    return {
      data: paginated.data,
      meta: {
        ...paginated.meta,
        unreadCount,
      },
    };
  }

  async markAsRead(
    notificationId: string,
    user: AuthUser,
  ): Promise<{ id: string; isRead: true }> {
    const [existing] = await this.db
      .select({
        id: notifications.id,
        userId: notifications.userId,
        isRead: notifications.isRead,
      })
      .from(notifications)
      .where(
        and(
          eq(notifications.id, notificationId),
          eq(notifications.userId, user.id),
        ),
      )
      .limit(1);

    if (!existing) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Notification not found.',
      );
    }

    if (!existing.isRead) {
      await this.db
        .update(notifications)
        .set({ isRead: true, readAt: new Date() })
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.userId, user.id),
          ),
        );
    }

    return { id: notificationId, isRead: true };
  }

  async markAllAsRead(user: AuthUser): Promise<{ updatedCount: number }> {
    const updated = await this.db
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, user.id),
          eq(notifications.isRead, false),
        ),
      )
      .returning({ id: notifications.id });

    return { updatedCount: updated.length };
  }
}
