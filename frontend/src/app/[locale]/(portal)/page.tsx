'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Gauge,
  RefreshCw,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { DeliverableDetailDrawer } from '@/components/features/deliverables/deliverable-detail-drawer';
import { DataTable } from '@/components/shared/data-table';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMeQuery } from '@/hooks/use-auth';
import { formatNotificationText } from '@/hooks/use-notification-stream';
import { Link } from '@/i18n/navigation';
import {
  dashboardApi,
  type DashboardDeliverableItem,
} from '@/lib/api/dashboard';

const BENTO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function DashboardPage(): React.ReactElement {
  const tDash = useTranslations('dashboard');
  const tRoles = useTranslations('roles');
  const tNotif = useTranslations('notifications');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  const [selectedDeliverableId, setSelectedDeliverableId] = React.useState<
    string | null
  >(null);

  const meQuery = useMeQuery(true);
  const user = meQuery.data?.user;

  const statsQuery = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: () => dashboardApi.getStats(),
    enabled: Boolean(user),
  });

  const columns = React.useMemo<ColumnDef<DashboardDeliverableItem>[]>(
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
          <button
            type="button"
            onClick={() => setSelectedDeliverableId(row.original.id)}
            className="min-w-0 max-w-xs truncate text-left font-medium text-[var(--text-primary)] hover:underline"
          >
            {row.original.title}
          </button>
        ),
      },
      {
        accessorKey: 'projectCode',
        header: tDash('columns.project'),
        cell: ({ row }) => (
          <Link
            href={`/projects/${row.original.projectId}`}
            className="font-mono text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {row.original.projectCode}
          </Link>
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

  const stats = statsQuery.data;
  const kpiCards = [
    {
      key: 'activeProjects',
      label: tDash('kpi.activeProjects'),
      value: stats ? String(stats.kpis.activeProjectsCount) : '0',
      icon: FolderKanban,
    },
    {
      key: 'pendingApprovals',
      label: tDash('kpi.pendingApprovals'),
      value: stats ? String(stats.kpis.pendingApprovalsCount) : '0',
      icon: Clock,
    },
    {
      key: 'onTimeRate',
      label: tDash('kpi.onTimeApprovalRate'),
      value:
        stats?.kpis.onTimeApprovalRate !== null &&
        stats?.kpis.onTimeApprovalRate !== undefined
          ? `${stats.kpis.onTimeApprovalRate}%`
          : '—',
      icon: Gauge,
    },
    {
      key: 'approvedDeliverables',
      label: tDash('kpi.approvedDeliverables'),
      value: stats
        ? `${stats.kpis.approvedDeliverablesCount}/${stats.kpis.totalDeliverablesCount}`
        : '0/0',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          {meQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-7 w-56" />
              <Skeleton className="h-4 w-80" />
            </div>
          ) : (
            <>
              <h1 className="truncate text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {tDash('welcome', { name: user?.fullName ?? 'ClientHub' })}
              </h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {tDash('subtitle')}
              </p>
            </>
          )}
        </div>
        {user && (
          <span className="inline-flex w-fit shrink-0 items-center rounded-md border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--text-secondary)]">
            {tRoles(user.role)}
          </span>
        )}
      </section>

      {statsQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {tCommon('errorTitle')}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {tCommon('errorDescription')}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void statsQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tCommon('retry')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpiCards.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.key}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(index, 6) * 0.03,
                    ease: BENTO_EASE,
                  }}
                >
                  <Card className="h-full">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardDescription className="truncate text-xs font-medium uppercase tracking-wide">
                        {item.label}
                      </CardDescription>
                      <Icon
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </CardHeader>
                    <CardContent>
                      {statsQuery.isLoading ? (
                        <Skeleton className="h-8 w-20" />
                      ) : (
                        <div className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-[var(--text-primary)]">
                          {item.value}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </section>

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Pending Approvals Bento Tile */}
            <motion.div
              className="lg:col-span-7"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.12, ease: BENTO_EASE }}
            >
              <Card className="h-full">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div className="min-w-0">
                    <CardTitle>{tDash('pendingTitle')}</CardTitle>
                    <CardDescription>{tDash('pendingDescription')}</CardDescription>
                  </div>
                  <Button asChild variant="ghost" size="sm" className="shrink-0">
                    <Link href="/projects">
                      {tDash('viewProjects')}
                      <ArrowRight className="ml-1 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {statsQuery.isLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-14 w-full rounded-xl" />
                      <Skeleton className="h-14 w-full rounded-xl" />
                      <Skeleton className="h-14 w-full rounded-xl" />
                    </div>
                  ) : !stats || stats.pendingApprovals.length === 0 ? (
                    <EmptyState
                      icon={CheckCircle2}
                      title={tDash('pendingEmptyTitle')}
                      description={tDash('pendingEmptyDescription')}
                    />
                  ) : (
                    <div className="divide-y divide-[var(--border-default)] rounded-xl border border-[var(--border-default)]">
                      {stats.pendingApprovals.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedDeliverableId(item.id)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs text-[var(--text-secondary)]">
                                {item.code}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {item.projectCode}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                v{item.currentVersion}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                          </div>
                          <StatusBadge status={item.status} />
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            {/* Recent Activity Bento Tile */}
            <motion.div
              className="lg:col-span-5"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.15, ease: BENTO_EASE }}
            >
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <Activity
                      className="h-4 w-4 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <CardTitle>{tDash('activityTitle')}</CardTitle>
                  </div>
                  <CardDescription>{tDash('activityDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  {statsQuery.isLoading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-12 w-full rounded-xl" />
                      <Skeleton className="h-12 w-full rounded-xl" />
                      <Skeleton className="h-12 w-full rounded-xl" />
                    </div>
                  ) : !stats || stats.recentActivity.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                      {tDash('activityEmpty')}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {stats.recentActivity.slice(0, 6).map((act) => (
                        <div
                          key={act.id}
                          className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5"
                        >
                          <p className="line-clamp-2 text-xs leading-relaxed text-[var(--text-primary)]">
                            {formatNotificationText(act, tNotif)}
                          </p>
                          <p className="mt-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                            {format.dateTime(new Date(act.createdAt), {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          </section>

          <Card>
            <CardHeader>
              <CardTitle>{tDash('recentTitle')}</CardTitle>
              <CardDescription>{tDash('recentDescription')}</CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={columns}
                data={stats?.recentDeliverables ?? []}
                isLoading={statsQuery.isLoading}
                emptyTitle={tDash('recentEmptyTitle')}
                emptyDescription={tDash('recentEmptyDescription')}
              />
            </CardContent>
          </Card>
        </>
      )}

      <DeliverableDetailDrawer
        deliverableId={selectedDeliverableId}
        open={selectedDeliverableId !== null}
        onOpenChange={(next) => {
          if (!next) {
            setSelectedDeliverableId(null);
          }
        }}
      />
    </div>
  );
}
