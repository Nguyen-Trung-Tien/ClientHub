'use client';

import * as React from 'react';
import {
  Archive,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  Loader,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils/cn';

export type EntityStatus =
  | 'DRAFT'
  | 'INTERNAL_REVIEW'
  | 'CLIENT_REVIEW'
  | 'APPROVED'
  | 'CHANGES_REQUESTED'
  | 'ACTIVE'
  | 'ON_HOLD'
  | 'COMPLETED'
  | 'ARCHIVED'
  | 'PLANNED'
  | 'IN_PROGRESS';

interface StatusStyle {
  classes: string;
  Icon: LucideIcon;
}

const STATUS_STYLE_MAP: Record<EntityStatus, StatusStyle> = {
  DRAFT: {
    classes:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    Icon: FileEdit,
  },
  INTERNAL_REVIEW: {
    classes:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    Icon: Eye,
  },
  CLIENT_REVIEW: {
    classes:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    Icon: Clock,
  },
  APPROVED: {
    classes:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  CHANGES_REQUESTED: {
    classes:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    Icon: RotateCcw,
  },
  ACTIVE: {
    classes:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    Icon: PlayCircle,
  },
  ON_HOLD: {
    classes:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    Icon: PauseCircle,
  },
  COMPLETED: {
    classes:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    Icon: CheckCircle2,
  },
  ARCHIVED: {
    classes:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    Icon: Archive,
  },
  PLANNED: {
    classes:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    Icon: CalendarClock,
  },
  IN_PROGRESS: {
    classes:
      'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    Icon: Loader,
  },
};

export interface StatusBadgeProps {
  status: EntityStatus;
  className?: string;
}

export function StatusBadge({
  status,
  className,
}: StatusBadgeProps): React.ReactElement {
  const tStatus = useTranslations('status');
  const { classes, Icon } = STATUS_STYLE_MAP[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium',
        classes,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{tStatus(status)}</span>
    </span>
  );
}
