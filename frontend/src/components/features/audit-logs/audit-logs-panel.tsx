'use client';

import * as React from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, Search } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { DataTable } from '@/components/shared/data-table';
import { Button } from '@/components/ui/button';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { auditLogsApi, type AuditLogItem } from '@/lib/api/audit-logs';

const ENTITY_TYPES = [
  'ALL',
  'PROJECT',
  'PROJECT_MEMBER',
  'MILESTONE',
  'DELIVERABLE',
  'ATTACHMENT',
  'COMMENT',
] as const;

export interface AuditLogsPanelProps {
  projectId?: string;
}

export function AuditLogsPanel({
  projectId,
}: AuditLogsPanelProps): React.ReactElement {
  const tAudit = useTranslations('auditLogs');
  const tRoles = useTranslations('roles');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  const [entityType, setEntityType] =
    React.useState<(typeof ENTITY_TYPES)[number]>('ALL');
  const [actionSearch, setActionSearch] = React.useState('');
  const [debouncedAction, setDebouncedAction] = React.useState('');
  const [inspectingLog, setInspectingLog] = React.useState<AuditLogItem | null>(
    null,
  );

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedAction(actionSearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [actionSearch]);

  const logsQuery = useInfiniteQuery({
    queryKey: [
      'audit-logs',
      {
        projectId: projectId ?? null,
        entityType,
        action: debouncedAction,
      },
    ],
    queryFn: ({ pageParam }) =>
      auditLogsApi.list({
        cursor: pageParam,
        limit: 20,
        projectId,
        entityType: entityType === 'ALL' ? undefined : entityType,
        action: debouncedAction || undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
  });

  const items = React.useMemo(
    () => logsQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [logsQuery.data],
  );

  const columns = React.useMemo<ColumnDef<AuditLogItem>[]>(
    () => [
      {
        accessorKey: 'createdAt',
        header: tAudit('columns.timestamp'),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {format.dateTime(new Date(row.original.createdAt), {
              dateStyle: 'short',
              timeStyle: 'medium',
            })}
          </span>
        ),
      },
      {
        accessorKey: 'actor.fullName',
        header: tAudit('columns.actor'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-[14rem]">
            <p className="truncate text-xs font-medium text-[var(--text-primary)]">
              {row.original.actor.fullName}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {tRoles(row.original.actor.role)}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'action',
        header: tAudit('columns.action'),
        cell: ({ row }) => (
          <span className="inline-flex rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-primary)]">
            {row.original.action}
          </span>
        ),
      },
      {
        accessorKey: 'entityType',
        header: tAudit('columns.entity'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              {row.original.entityType}
            </span>
            <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
              {row.original.entityId.slice(0, 8)}
            </p>
          </div>
        ),
      },
      {
        id: 'details',
        header: tAudit('columns.details'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setInspectingLog(row.original)}
          >
            <Eye className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            {tAudit('viewDiff')}
          </Button>
        ),
      },
    ],
    [format, tAudit, tRoles],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:w-56">
          <Select
            value={entityType}
            onValueChange={(val) =>
              setEntityType(val as (typeof ENTITY_TYPES)[number])
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={tAudit('filterEntityPlaceholder')} />
            </SelectTrigger>
            <SelectContent>
              {ENTITY_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {type === 'ALL' ? tAudit('allEntities') : type}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            value={actionSearch}
            onChange={(e) => setActionSearch(e.target.value)}
            placeholder={tAudit('filterActionPlaceholder')}
            className="pl-9 font-mono text-xs"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={items}
        isLoading={logsQuery.isLoading}
        isError={logsQuery.isError}
        onRetry={() => void logsQuery.refetch()}
        emptyTitle={tAudit('emptyTitle')}
        emptyDescription={tAudit('emptyDescription')}
        hasMore={logsQuery.hasNextPage}
        isLoadingMore={logsQuery.isFetchingNextPage}
        onLoadMore={() => void logsQuery.fetchNextPage()}
      />

      <Modal
        open={inspectingLog !== null}
        onOpenChange={(next) => {
          if (!next) setInspectingLog(null);
        }}
      >
        <ModalContent closeLabel={tCommon('close')} className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>{tAudit('diffTitle')}</ModalTitle>
            <ModalDescription className="font-mono text-xs">
              {inspectingLog?.action} — {inspectingLog?.entityType} (
              {inspectingLog?.entityId})
            </ModalDescription>
          </ModalHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {tAudit('beforeState')}
              </p>
              <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]">
                {inspectingLog?.beforeState
                  ? JSON.stringify(inspectingLog.beforeState, null, 2)
                  : tAudit('noState')}
              </pre>
            </div>
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {tAudit('afterState')}
              </p>
              <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]">
                {inspectingLog?.afterState
                  ? JSON.stringify(inspectingLog.afterState, null, 2)
                  : tAudit('noState')}
              </pre>
            </div>
          </div>
        </ModalContent>
      </Modal>
    </div>
  );
}
