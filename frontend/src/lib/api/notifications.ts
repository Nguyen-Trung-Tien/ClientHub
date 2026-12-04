import {
  apiClient,
  type CursorMeta,
  type PaginatedResponse,
} from '@/lib/api-client';

export type NotificationType =
  | 'DELIVERABLE_SUBMITTED'
  | 'DELIVERABLE_APPROVED'
  | 'CHANGES_REQUESTED'
  | 'COMMENT_ADDED'
  | 'MEMBER_ADDED'
  | 'PROJECT_UPDATED';

export interface NotificationItem {
  id: string;
  userId: string;
  projectId: string | null;
  type: NotificationType;
  titleKey: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsMeta extends CursorMeta {
  unreadCount: number;
}

export const notificationsApi = {
  list(params?: {
    cursor?: string;
    limit?: number;
    unreadOnly?: boolean;
  }): Promise<PaginatedResponse<NotificationItem, NotificationsMeta>> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) {
      searchParams.set('cursor', params.cursor);
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.unreadOnly !== undefined) {
      searchParams.set('unreadOnly', String(params.unreadOnly));
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<NotificationItem, NotificationsMeta>(
      `/notifications${qs ? `?${qs}` : ''}`,
    );
  },

  markRead(id: string): Promise<{ id: string; isRead: true }> {
    return apiClient.patch<{ id: string; isRead: true }>(
      `/notifications/${id}/read`,
    );
  },

  markAllRead(): Promise<{ updatedCount: number }> {
    return apiClient.post<{ updatedCount: number }>('/notifications/read-all');
  },
};
