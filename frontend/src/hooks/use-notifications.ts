'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { PaginatedResponse } from '@/lib/api-client';
import {
  notificationsApi,
  type NotificationItem,
  type NotificationsMeta,
} from '@/lib/api/notifications';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';

type NotificationsInfiniteData = InfiniteData<
  PaginatedResponse<NotificationItem, NotificationsMeta>,
  string | undefined
>;

export function useNotificationsQuery(unreadOnly = false) {
  return useInfiniteQuery({
    queryKey: ['notifications', { unreadOnly }],
    queryFn: ({ pageParam }) =>
      notificationsApi.list({
        cursor: pageParam,
        limit: 15,
        unreadOnly,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore ? (lastPage.meta.nextCursor ?? undefined) : undefined,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previousQueries =
        queryClient.getQueriesData<NotificationsInfiniteData>({
          queryKey: ['notifications'],
        });

      for (const [key, snapshot] of previousQueries) {
        if (!snapshot) {
          continue;
        }
        let decremented = false;
        const nextPages = snapshot.pages.map((page) => {
          const updatedData = page.data.map((item) => {
            if (item.id === id && !item.isRead) {
              decremented = true;
              return { ...item, isRead: true, readAt: new Date().toISOString() };
            }
            return item;
          });
          return {
            ...page,
            data: updatedData,
            meta: {
              ...page.meta,
              unreadCount: decremented
                ? Math.max(0, page.meta.unreadCount - 1)
                : page.meta.unreadCount,
            },
          };
        });
        queryClient.setQueryData<NotificationsInfiniteData>(key, {
          ...snapshot,
          pages: nextPages,
        });
      }

      return { previousQueries };
    },
    onError: (err, _id, context) => {
      if (context?.previousQueries) {
        for (const [key, snapshot] of context.previousQueries) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(mapErrorToMessage(err, tErrors));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previousQueries =
        queryClient.getQueriesData<NotificationsInfiniteData>({
          queryKey: ['notifications'],
        });

      for (const [key, snapshot] of previousQueries) {
        if (!snapshot) {
          continue;
        }
        const now = new Date().toISOString();
        const nextPages = snapshot.pages.map((page) => ({
          ...page,
          data: page.data.map((item) => ({
            ...item,
            isRead: true,
            readAt: item.readAt ?? now,
          })),
          meta: {
            ...page.meta,
            unreadCount: 0,
          },
        }));
        queryClient.setQueryData<NotificationsInfiniteData>(key, {
          ...snapshot,
          pages: nextPages,
        });
      }

      return { previousQueries };
    },
    onError: (err, _vars, context) => {
      if (context?.previousQueries) {
        for (const [key, snapshot] of context.previousQueries) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(mapErrorToMessage(err, tErrors));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
