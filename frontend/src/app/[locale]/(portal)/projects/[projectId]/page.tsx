'use client';

import * as React from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { motion } from 'motion/react';
import { ArrowLeft, Plus, RefreshCw } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { DeliverableDetailDrawer } from '@/components/features/deliverables/deliverable-detail-drawer';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Link } from '@/i18n/navigation';
import {
  deliverablesApi,
  type DeliverableSummary,
} from '@/lib/api/deliverables';
import { projectsApi } from '@/lib/api/projects';
import { cn } from '@/lib/utils/cn';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import { useAuthStore } from '@/stores/auth-store';

const DELIVERABLE_STATUS_FILTERS = [
  'ALL',
  'DRAFT',
  'INTERNAL_REVIEW',
  'CLIENT_REVIEW',
  'APPROVED',
  'CHANGES_REQUESTED',
] as const;

export default function ProjectDetailPage(): React.ReactElement {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const projectId = params.projectId;
  const queryDeliverableId = searchParams.get('deliverableId');

  const tProjects = useTranslations('projects');
  const tDlv = useTranslations('deliverables');
  const tStatus = useTranslations('status');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = React.useState<
    (typeof DELIVERABLE_STATUS_FILTERS)[number]
  >('ALL');
  const [selectedDeliverableId, setSelectedDeliverableId] = React.useState<
    string | null
  >(queryDeliverableId);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newReleaseNotes, setNewReleaseNotes] = React.useState('');

  React.useEffect(() => {
    if (queryDeliverableId) {
      setSelectedDeliverableId(queryDeliverableId);
    }
  }, [queryDeliverableId]);

  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectsApi.getDetail(projectId),
    enabled: Boolean(projectId),
  });

  const deliverablesQuery = useInfiniteQuery({
    queryKey: ['deliverables', projectId, { status: statusFilter }],
    enabled: Boolean(projectId),
    queryFn: ({ pageParam }) =>
      deliverablesApi.listByProject(projectId, {
        cursor: pageParam,
        limit: 20,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore ? (lastPage.meta.nextCursor ?? undefined) : undefined,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      deliverablesApi.create(projectId, {
        title: newTitle.trim(),
        releaseNotes: newReleaseNotes.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(tDlv('createSuccess'));
      setCreateOpen(false);
      setNewTitle('');
      setNewReleaseNotes('');
      void queryClient.invalidateQueries({ queryKey: ['deliverables', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setSelectedDeliverableId(created.id);
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const items = React.useMemo(
    () => deliverablesQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [deliverablesQuery.data],
  );

  const columns = React.useMemo<ColumnDef<DeliverableSummary>[]>(
    () => [
      {
        accessorKey: 'code',
        header: tDlv('columns.code'),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
            {row.original.code}
          </span>
        ),
      },
      {
        accessorKey: 'title',
        header: tDlv('columns.title'),
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setSelectedDeliverableId(row.original.id)}
            className="min-w-0 max-w-sm truncate text-left font-medium text-[var(--text-primary)] hover:underline"
          >
            {row.original.title}
          </button>
        ),
      },
      {
        accessorKey: 'currentVersion',
        header: tDlv('columns.version'),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            v{row.original.currentVersion}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: tDlv('columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'updatedAt',
        header: tDlv('columns.updatedAt'),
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
    [format, tDlv],
  );

  const canCreateDeliverable =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'PROJECT_MANAGER' ||
    user?.role === 'MEMBER';

  const visibleStatuses =
    user?.role === 'CLIENT'
      ? DELIVERABLE_STATUS_FILTERS.filter(
          (s) => s !== 'DRAFT' && s !== 'INTERNAL_REVIEW',
        )
      : DELIVERABLE_STATUS_FILTERS;

  const project = projectQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="outline" size="icon" className="shrink-0">
            <Link href="/projects" aria-label={tProjects('backToList')}>
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </Button>
          {projectQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-64" />
            </div>
          ) : project ? (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                  {project.code}
                </span>
                <StatusBadge status={project.status} />
                <span className="font-mono text-xs text-[var(--text-muted)]">
                  {project.deliverableStats.progressPercent}%
                </span>
              </div>
              <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                {project.name}
              </h1>
            </div>
          ) : null}
        </div>

        {canCreateDeliverable && (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {tDlv('createTitle')}
          </Button>
        )}
      </div>

      {projectQuery.isError ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {tCommon('errorTitle')}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void projectQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tCommon('retry')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="space-y-3">
            <div>
              <CardTitle>{tDlv('listTitle')}</CardTitle>
              <CardDescription>{tDlv('listDescription')}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1 w-fit">
              {visibleStatuses.map((status) => {
                const active = statusFilter === status;
                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={cn(
                      'relative rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="deliverables-status-pill"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-[var(--bg-surface)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">
                      {status === 'ALL' ? tCommon('all') : tStatus(status)}
                    </span>
                  </button>
                );
              })}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <DataTable
              columns={columns}
              data={items}
              isLoading={deliverablesQuery.isLoading}
              emptyTitle={tDlv('emptyTitle')}
              emptyDescription={tDlv('emptyDescription')}
            />
            {deliverablesQuery.hasNextPage && (
              <div className="text-center">
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={deliverablesQuery.isFetchingNextPage}
                  onClick={() => void deliverablesQuery.fetchNextPage()}
                >
                  {tCommon('loadMore')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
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

      <Modal
        open={createOpen}
        onOpenChange={(next) => {
          if (!createMutation.isPending) {
            setCreateOpen(next);
          }
        }}
      >
        <ModalContent closeLabel={tCommon('close')}>
          <ModalHeader>
            <ModalTitle>{tDlv('createTitle')}</ModalTitle>
            <ModalDescription>{tDlv('createDescription')}</ModalDescription>
          </ModalHeader>
          <div className="space-y-3">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={tDlv('titlePlaceholder')}
              maxLength={200}
            />
            <Textarea
              value={newReleaseNotes}
              onChange={(e) => setNewReleaseNotes(e.target.value)}
              placeholder={tDlv('releaseNotesPlaceholder')}
              rows={3}
            />
          </div>
          <ModalFooter>
            <Button
              variant="outline"
              disabled={createMutation.isPending}
              onClick={() => setCreateOpen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              disabled={newTitle.trim().length < 3}
              isLoading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {tCommon('save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
