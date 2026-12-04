'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { NotificationItem } from '@/lib/api/notifications';
import { useAuthStore } from '@/stores/auth-store';

const MAX_CONSECUTIVE_ERRORS = 5;
const RECONNECT_DELAY_MS = 2000;

export function formatNotificationText(
  item: Pick<NotificationItem, 'titleKey' | 'payload'>,
  tNotifications: (key: string, values?: Record<string, string | number>) => string,
): string {
  const shortKey = item.titleKey.startsWith('notifications.')
    ? item.titleKey.slice('notifications.'.length)
    : item.titleKey;

  const deliverableCode =
    typeof item.payload['deliverableCode'] === 'string'
      ? item.payload['deliverableCode']
      : '';
  const deliverableTitle =
    typeof item.payload['deliverableTitle'] === 'string'
      ? item.payload['deliverableTitle']
      : '';
  const projectName =
    typeof item.payload['projectName'] === 'string'
      ? item.payload['projectName']
      : '';
  const versionNumber =
    typeof item.payload['versionNumber'] === 'number'
      ? item.payload['versionNumber']
      : 1;

  try {
    return tNotifications(`events.${shortKey}`, {
      code: deliverableCode,
      title: deliverableTitle,
      project: projectName,
      version: versionNumber,
    });
  } catch {
    return deliverableTitle || deliverableCode || shortKey;
  }
}

export function useNotificationStream(): void {
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const tNotifications = useTranslations('notifications');

  React.useEffect(() => {
    if (!user?.id) {
      return;
    }

    let isDisposed = false;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let consecutiveErrors = 0;

    const cleanupSource = (): void => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (eventSource !== null) {
        eventSource.close();
        eventSource = null;
      }
    };

    const connect = (): void => {
      if (isDisposed) {
        return;
      }
      cleanupSource();

      const source = new EventSource('/api/v1/notifications/stream', {
        withCredentials: true,
      });
      eventSource = source;

      source.addEventListener('open', () => {
        consecutiveErrors = 0;
      });

      source.addEventListener('ping', () => {
        consecutiveErrors = 0;
      });

      source.addEventListener('notification', (event) => {
        consecutiveErrors = 0;
        try {
          const parsed = JSON.parse(
            (event as MessageEvent<string>).data,
          ) as NotificationItem;

          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
          void queryClient.invalidateQueries({ queryKey: ['deliverables'] });
          if (parsed.payload && typeof parsed.payload['deliverableId'] === 'string') {
            void queryClient.invalidateQueries({
              queryKey: ['deliverable', parsed.payload['deliverableId']],
            });
            void queryClient.invalidateQueries({
              queryKey: ['comments', parsed.payload['deliverableId']],
            });
          }

          const message = formatNotificationText(parsed, tNotifications);
          if (parsed.type === 'DELIVERABLE_APPROVED') {
            toast.success(message);
          } else {
            toast.info(message);
          }
        } catch {
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
        }
      });

      source.onerror = async () => {
        if (isDisposed) {
          return;
        }
        consecutiveErrors += 1;

        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          source.close();
          eventSource = null;
          try {
            const refreshRes = await fetch('/api/v1/auth/refresh', {
              method: 'POST',
              credentials: 'include',
            });
            if (refreshRes.ok && !isDisposed) {
              consecutiveErrors = 0;
              reconnectTimer = setTimeout(connect, RECONNECT_DELAY_MS);
            }
          } catch {
            // Stop reconnecting if session cannot be refreshed
          }
        }
      };
    };

    connect();

    return () => {
      isDisposed = true;
      cleanupSource();
    };
  }, [queryClient, tNotifications, user?.id]);
}
