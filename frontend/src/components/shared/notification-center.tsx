'use client';

import * as React from 'react';
import { Bell, Check, CheckCheck, MessageSquare, FileCheck2, AlertCircle, Send, UserPlus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { formatNotificationText } from '@/hooks/use-notification-stream';
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '@/hooks/use-notifications';
import { useRouter } from '@/i18n/navigation';
import type { NotificationItem, NotificationType } from '@/lib/api/notifications';
import { cn } from '@/lib/utils/cn';

function NotificationIcon({ type }: { type: NotificationType }): React.ReactElement {
  switch (type) {
    case 'DELIVERABLE_APPROVED':
      return <FileCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.75} aria-hidden="true" />;
    case 'CHANGES_REQUESTED':
      return <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" strokeWidth={1.75} aria-hidden="true" />;
    case 'COMMENT_ADDED':
      return <MessageSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" strokeWidth={1.75} aria-hidden="true" />;
    case 'MEMBER_ADDED':
      return <UserPlus className="h-4 w-4 text-indigo-600 dark:text-indigo-400" strokeWidth={1.75} aria-hidden="true" />;
    case 'DELIVERABLE_SUBMITTED':
    case 'PROJECT_UPDATED':
    default:
      return <Send className="h-4 w-4 text-amber-600 dark:text-amber-400" strokeWidth={1.75} aria-hidden="true" />;
  }
}

export function NotificationCenter(): React.ReactElement {
  const [open, setOpen] = React.useState(false);
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const router = useRouter();
  const format = useFormatter();
  const tNav = useTranslations('nav');
  const tNotif = useTranslations('notifications');
  const tCommon = useTranslations('common');

  const query = useNotificationsQuery(unreadOnly);
  const markReadMutation = useMarkNotificationReadMutation();
  const markAllMutation = useMarkAllNotificationsReadMutation();

  const items = React.useMemo(
    () => query.data?.pages.flatMap((p) => p.data) ?? [],
    [query.data],
  );
  const unreadCount = query.data?.pages[0]?.meta.unreadCount ?? 0;

  const handleSelectItem = (item: NotificationItem): void => {
    if (!item.isRead) {
      markReadMutation.mutate(item.id);
    }
    const projectId = item.projectId;
    const deliverableId =
      typeof item.payload['deliverableId'] === 'string'
        ? item.payload['deliverableId']
        : null;

    if (projectId && deliverableId) {
      setOpen(false);
      router.push(`/projects/${projectId}?deliverableId=${deliverableId}`);
    } else if (projectId) {
      setOpen(false);
      router.push(`/projects/${projectId}`);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={tNav('notifications')}
          title={tNav('notifications')}
        >
          <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-brand)] px-1 font-mono text-[10px] font-semibold tabular-nums text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-96 p-0 z-[60]">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-default)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {tNav('notifications')}
            </h3>
            {unreadCount > 0 && (
              <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant={unreadOnly ? 'secondary' : 'ghost'}
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => setUnreadOnly((prev) => !prev)}
            >
              {tNotif('unreadOnly')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              disabled={unreadCount === 0 || markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="mr-1 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tNotif('markAllRead')}
            </Button>
          </div>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-default)]">
          {query.isLoading ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm font-medium text-[var(--text-primary)]">
                {tNotif('emptyTitle')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {tNotif('emptyDescription')}
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectItem(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectItem(item);
                  }
                }}
                className={cn(
                  'flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]',
                  !item.isRead && 'bg-[var(--bg-subtle)]/50',
                )}
              >
                <div className="mt-0.5 shrink-0 rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5">
                  <NotificationIcon type={item.type} />
                </div>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      'line-clamp-2 text-xs leading-relaxed text-[var(--text-primary)]',
                      !item.isRead && 'font-medium',
                    )}
                  >
                    {formatNotificationText(item, tNotif)}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {format.dateTime(new Date(item.createdAt), {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
                {!item.isRead && (
                  <button
                    type="button"
                    aria-label={tNotif('markRead')}
                    title={tNotif('markRead')}
                    onClick={(e) => {
                      e.stopPropagation();
                      markReadMutation.mutate(item.id);
                    }}
                    className="mt-0.5 shrink-0 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        {query.hasNextPage && (
          <div className="border-t border-[var(--border-default)] p-2 text-center">
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs"
              isLoading={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {tCommon('loadMore')}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
