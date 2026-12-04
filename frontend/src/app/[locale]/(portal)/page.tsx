'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, Clock, FolderKanban, Layers } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge, type EntityStatus } from '@/components/shared/status-badge';
import { useMeQuery } from '@/hooks/use-auth';

interface SampleDeliverableRow {
  id: string;
  code: string;
  title: string;
  project: string;
  status: EntityStatus;
  updatedAt: string;
}

const SAMPLE_ROWS: SampleDeliverableRow[] = [
  {
    id: '1',
    code: 'DLV-001',
    title: 'Design System & Tactile UI Kit v1.0',
    project: 'PRJ-001',
    status: 'APPROVED',
    updatedAt: '2026-12-03T10:00:00.000Z',
  },
  {
    id: '2',
    code: 'DLV-002',
    title: 'Client Portal Authentication & RBAC Flow',
    project: 'PRJ-001',
    status: 'CLIENT_REVIEW',
    updatedAt: '2026-12-04T02:30:00.000Z',
  },
  {
    id: '3',
    code: 'DLV-003',
    title: 'API Integration Specification & Error Mapping',
    project: 'PRJ-002',
    status: 'INTERNAL_REVIEW',
    updatedAt: '2026-12-04T04:15:00.000Z',
  },
  {
    id: '4',
    code: 'DLV-004',
    title: 'Responsive Mobile Navigation Drawer',
    project: 'PRJ-002',
    status: 'CHANGES_REQUESTED',
    updatedAt: '2026-12-04T06:00:00.000Z',
  },
];

export default function DashboardPage(): React.ReactElement {
  const tDash = useTranslations('dashboard');
  const tRoles = useTranslations('roles');
  const tStatus = useTranslations('status');
  const format = useFormatter();

  const { data, isLoading } = useMeQuery(true);
  const user = data?.user;

  const columns = React.useMemo<ColumnDef<SampleDeliverableRow>[]>(
    () => [
      {
        accessorKey: 'code',
        header: tDash('columns.code'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'title',
        header: tDash('columns.title'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-xs truncate font-medium">
            {row.original.title}
          </div>
        ),
      },
      {
        accessorKey: 'project',
        header: tDash('columns.project'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {row.original.project}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: tDash('columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'updatedAt',
        header: tDash('columns.updatedAt'),
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {format.dateTime(new Date(row.original.updatedAt), {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </span>
        ),
      },
    ],
    [format, tDash],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="min-w-0 space-y-1">
        <h1 className="truncate text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {tDash('title')}
        </h1>
        {isLoading ? (
          <Skeleton className="h-5 w-72" />
        ) : (
          <p className="truncate text-sm text-[var(--text-secondary)]">
            {tDash('subtitle', { name: user?.fullName ?? 'ClientHub' })}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>{tDash('kpi.activeProjects')}</CardDescription>
            <FolderKanban className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">2</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>{tDash('kpi.pendingReviews')}</CardDescription>
            <Clock className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">1</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>{tDash('kpi.approvedDeliverables')}</CardDescription>
            <CheckCircle2 className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">1</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription>{tDash('kpi.activePhase')}</CardDescription>
            <Layers className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold">1B</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tDash('accountCardTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : user ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-muted)]">{tDash('emailLabel')}</p>
                <p className="mt-1 truncate font-mono text-sm">{user.email}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-muted)]">{tDash('roleLabel')}</p>
                <p className="mt-1 truncate text-sm font-medium">{tRoles(user.role)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[var(--text-muted)]">{tDash('statusLabel')}</p>
                <div className="mt-1">
                  {user.status === 'ACTIVE' ? (
                    <StatusBadge status="ACTIVE" />
                  ) : (
                    <span className="font-mono text-sm">{tStatus('DRAFT')}</span>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[var(--text-primary)]">
            {tDash('sampleTableTitle')}
          </h2>
          <p className="truncate text-sm text-[var(--text-secondary)]">
            {tDash('sampleTableDescription')}
          </p>
        </div>

        <DataTable columns={columns} data={SAMPLE_ROWS} />
      </div>
    </div>
  );
}
