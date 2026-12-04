'use client';

import * as React from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { MilestoneFormModal } from '@/components/features/milestones/milestone-form-modal';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-boundary';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  deliverablesApi,
  type DeliverableSummary,
} from '@/lib/api/deliverables';
import { projectsApi, type MilestoneItem } from '@/lib/api/projects';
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

export interface MilestonesDeliverablesPanelProps {
  projectId: string;
  onSelectDeliverable: (deliverableId: string) => void;
}

export function MilestonesDeliverablesPanel({
  projectId,
  onSelectDeliverable,
}: MilestonesDeliverablesPanelProps): React.ReactElement {
  const tMilestones = useTranslations('milestones');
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
  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [collapsedMilestones, setCollapsedMilestones] = React.useState<
    Record<string, boolean>
  >({});

  const [milestoneModalOpen, setMilestoneModalOpen] = React.useState(false);
  const [editingMilestone, setEditingMilestone] =
    React.useState<MilestoneItem | null>(null);
  const [deletingMilestone, setDeletingMilestone] =
    React.useState<MilestoneItem | null>(null);

  const [createDeliverableOpen, setCreateDeliverableOpen] =
    React.useState(false);
  const [newTitle, setNewTitle] = React.useState('');
  const [newDescription, setNewDescription] = React.useState('');
  const [newReleaseNotes, setNewReleaseNotes] = React.useState('');
  const [newMilestoneId, setNewMilestoneId] = React.useState<string>('NONE');

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const milestonesQuery = useQuery({
    queryKey: ['milestones', projectId],
    queryFn: () => projectsApi.listMilestones(projectId),
    enabled: Boolean(projectId),
  });

  const deliverablesQuery = useInfiniteQuery({
    queryKey: [
      'deliverables',
      projectId,
      { status: statusFilter, search: debouncedSearch },
    ],
    enabled: Boolean(projectId),
    queryFn: ({ pageParam }) =>
      deliverablesApi.listByProject(projectId, {
        cursor: pageParam,
        limit: 50,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
  });

  const createDeliverableMutation = useMutation({
    mutationFn: () =>
      deliverablesApi.create(projectId, {
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        milestoneId: newMilestoneId === 'NONE' ? undefined : newMilestoneId,
        releaseNotes: newReleaseNotes.trim() || undefined,
      }),
    onSuccess: (created) => {
      toast.success(tDlv('createSuccess'));
      setCreateDeliverableOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewReleaseNotes('');
      setNewMilestoneId('NONE');
      void queryClient.invalidateQueries({
        queryKey: ['deliverables', projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onSelectDeliverable(created.id);
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: (milestoneId: string) =>
      projectsApi.removeMilestone(milestoneId),
    onSuccess: () => {
      toast.success(tMilestones('deleteSuccess'));
      setDeletingMilestone(null);
      void queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
      void queryClient.invalidateQueries({
        queryKey: ['deliverables', projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const canManageMilestones =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';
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

  const milestones = React.useMemo(
    () => milestonesQuery.data ?? [],
    [milestonesQuery.data],
  );

  const deliverables = React.useMemo(
    () => deliverablesQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [deliverablesQuery.data],
  );

  const deliverablesByMilestone = React.useMemo(() => {
    const map = new Map<string, DeliverableSummary[]>();
    const unassigned: DeliverableSummary[] = [];

    for (const item of deliverables) {
      if (item.milestoneId) {
        const list = map.get(item.milestoneId) ?? [];
        list.push(item);
        map.set(item.milestoneId, list);
      } else {
        unassigned.push(item);
      }
    }

    return { map, unassigned };
  }, [deliverables]);

  const toggleCollapse = (id: string): void => {
    setCollapsedMilestones((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreateDeliverableInMilestone = (milestoneId: string): void => {
    setNewMilestoneId(milestoneId);
    setCreateDeliverableOpen(true);
  };

  const renderDeliverableRow = (item: DeliverableSummary): React.ReactElement => (
    <button
      key={item.id}
      type="button"
      onClick={() => onSelectDeliverable(item.id)}
      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]/60"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0 rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-secondary)]">
          {item.code}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--text-primary)]">
          {item.title}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden font-mono text-xs text-[var(--text-secondary)] sm:inline">
          v{item.currentVersion}
        </span>
        <StatusBadge status={item.status} />
        <span className="hidden font-mono text-xs tabular-nums text-[var(--text-muted)] md:inline">
          {format.dateTime(new Date(item.updatedAt), { dateStyle: 'short' })}
        </span>
      </div>
    </button>
  );

  if (milestonesQuery.isError || deliverablesQuery.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void milestonesQuery.refetch();
          void deliverablesQuery.refetch();
        }}
      />
    );
  }

  const isLoading = milestonesQuery.isLoading || deliverablesQuery.isLoading;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
          {visibleStatuses.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'relative rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="deliverables-status-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                  />
                )}
                <span className="relative z-10">
                  {status === 'ALL' ? tCommon('all') : tStatus(status)}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tDlv('searchPlaceholder')}
              className="pl-9"
            />
          </div>

          {canManageMilestones && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditingMilestone(null);
                setMilestoneModalOpen(true);
              }}
            >
              <FolderPlus className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {tMilestones('newMilestone')}
            </Button>
          )}

          {canCreateDeliverable && (
            <Button
              size="sm"
              onClick={() => openCreateDeliverableInMilestone('NONE')}
            >
              <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {tDlv('createTitle')}
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : milestones.length === 0 && deliverables.length === 0 ? (
        <EmptyState
          title={tDlv('emptyTitle')}
          description={tDlv('emptyDescription')}
        />
      ) : (
        <div className="space-y-4">
          {milestones.map((ms) => {
            const msDeliverables = deliverablesByMilestone.map.get(ms.id) ?? [];
            const isCollapsed = Boolean(collapsedMilestones[ms.id]);

            return (
              <Card key={ms.id} className="overflow-hidden">
                <CardHeader className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/30 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(ms.id)}
                        className="mt-0.5 rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        aria-label={ms.title}
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                          <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                        )}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {ms.title}
                          </h3>
                          <StatusBadge status={ms.status} />
                        </div>
                        {ms.description && (
                          <p className="line-clamp-1 text-xs text-[var(--text-secondary)]">
                            {ms.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <Calendar className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                        <span className="font-mono tabular-nums">
                          {ms.dueDate
                            ? format.dateTime(new Date(ms.dueDate), {
                                dateStyle: 'medium',
                              })
                            : tMilestones('noDueDate')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent-brand)]"
                            style={{
                              width: `${ms.deliverableStats.progressPercent}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {tMilestones('progressLabel', {
                            approved: ms.deliverableStats.approved,
                            total: ms.deliverableStats.total,
                            percent: ms.deliverableStats.progressPercent,
                          })}
                        </span>
                      </div>

                      {canCreateDeliverable && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={tDlv('createTitle')}
                          onClick={() => openCreateDeliverableInMilestone(ms.id)}
                        >
                          <Plus className="h-4 w-4" strokeWidth={1.75} />
                        </Button>
                      )}

                      {canManageMilestones && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={tMilestones('editMilestone')}
                            onClick={() => {
                              setEditingMilestone(ms);
                              setMilestoneModalOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={tMilestones('deleteMilestone')}
                            onClick={() => setDeletingMilestone(ms)}
                          >
                            <Trash2
                              className="h-3.5 w-3.5 text-[var(--text-muted)] hover:text-rose-600"
                              strokeWidth={1.75}
                            />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardHeader>

                {!isCollapsed && (
                  <CardContent className="p-0">
                    {msDeliverables.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[var(--text-muted)]">
                        {tMilestones('emptyDeliverables')}
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--border-default)]">
                        {msDeliverables.map(renderDeliverableRow)}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}

          {deliverablesByMilestone.unassigned.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-[var(--border-default)] bg-[var(--bg-subtle)]/30 p-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                    {tMilestones('unassignedTitle')}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {tMilestones('unassignedDescription')}
                  </p>
                </div>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--border-default)] p-0">
                {deliverablesByMilestone.unassigned.map(renderDeliverableRow)}
              </CardContent>
            </Card>
          )}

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
        </div>
      )}

      <MilestoneFormModal
        projectId={projectId}
        open={milestoneModalOpen}
        onOpenChange={setMilestoneModalOpen}
        milestone={editingMilestone}
      />

      <ConfirmDialog
        open={deletingMilestone !== null}
        onOpenChange={(next) => {
          if (!next && !deleteMilestoneMutation.isPending) {
            setDeletingMilestone(null);
          }
        }}
        title={tMilestones('deleteConfirmTitle')}
        description={tMilestones('deleteConfirmDescription', {
          title: deletingMilestone?.title ?? '',
        })}
        variant="destructive"
        isLoading={deleteMilestoneMutation.isPending}
        onConfirm={async () => {
          if (deletingMilestone) {
            await deleteMilestoneMutation.mutateAsync(deletingMilestone.id);
          }
        }}
      />

      <Modal
        open={createDeliverableOpen}
        onOpenChange={(next) => {
          if (!createDeliverableMutation.isPending) {
            setCreateDeliverableOpen(next);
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
            {milestones.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tDlv('milestoneLabel')}
                </label>
                <Select
                  value={newMilestoneId}
                  onValueChange={setNewMilestoneId}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">{tDlv('noMilestone')}</SelectItem>
                    {milestones.map((ms) => (
                      <SelectItem key={ms.id} value={ms.id}>
                        {ms.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <Textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={tDlv('descriptionPlaceholder')}
              rows={2}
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
              disabled={createDeliverableMutation.isPending}
              onClick={() => setCreateDeliverableOpen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              disabled={newTitle.trim().length < 3}
              isLoading={createDeliverableMutation.isPending}
              onClick={() => createDeliverableMutation.mutate()}
            >
              {tCommon('save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
