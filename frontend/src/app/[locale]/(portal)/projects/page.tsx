'use client';

import * as React from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { motion } from 'motion/react';
import {
  Building2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ProjectFormModal } from '@/components/features/projects/project-form-modal';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Link } from '@/i18n/navigation';
import { projectsApi, type ProjectSummary } from '@/lib/api/projects';
import { cn } from '@/lib/utils/cn';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import { useAuthStore } from '@/stores/auth-store';

const STATUS_FILTERS = [
  'ALL',
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
] as const;

export default function ProjectsPage(): React.ReactElement {
  const tProjects = useTranslations('projects');
  const tStatus = useTranslations('status');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] =
    React.useState<(typeof STATUS_FILTERS)[number]>('ALL');
  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingProject, setEditingProject] =
    React.useState<ProjectSummary | null>(null);
  const [deletingProject, setDeletingProject] =
    React.useState<ProjectSummary | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const projectsQuery = useInfiniteQuery({
    queryKey: ['projects', { status: statusFilter, search: debouncedSearch }],
    queryFn: ({ pageParam }) =>
      projectsApi.list({
        cursor: pageParam,
        limit: 12,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch || undefined,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore
        ? (lastPage.meta.nextCursor ?? undefined)
        : undefined,
  });

  const deleteMutation = useMutation({
    mutationFn: (projectId: string) => projectsApi.remove(projectId),
    onSuccess: () => {
      toast.success(tProjects('deleteSuccess'));
      setDeletingProject(null);
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const items = React.useMemo(
    () => projectsQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [projectsQuery.data],
  );

  const canCreate = user?.role === 'SUPER_ADMIN';
  const canEdit =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';
  const canDelete = user?.role === 'SUPER_ADMIN';

  const columns = React.useMemo<ColumnDef<ProjectSummary>[]>(() => {
    const base: ColumnDef<ProjectSummary>[] = [
      {
        accessorKey: 'code',
        header: tProjects('columns.code'),
        cell: ({ row }) => (
          <Link
            href={`/projects/${row.original.id}`}
            className="font-mono text-xs font-semibold text-[var(--text-primary)] hover:underline"
          >
            {row.original.code}
          </Link>
        ),
      },
      {
        accessorKey: 'name',
        header: tProjects('columns.name'),
        cell: ({ row }) => (
          <div className="min-w-0 max-w-xs">
            <Link
              href={`/projects/${row.original.id}`}
              className="block truncate font-medium text-[var(--text-primary)] hover:underline"
            >
              {row.original.name}
            </Link>
            {row.original.description && (
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {row.original.description}
              </p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'clientOrganization',
        header: tProjects('columns.client'),
        cell: ({ row }) => (
          <span className="flex min-w-0 max-w-[12rem] items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Building2
              className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="truncate">{row.original.clientOrganization}</span>
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: tProjects('columns.status'),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'progressPercent',
        header: tProjects('columns.progress'),
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent-brand)] transition-all"
                style={{ width: `${row.original.progressPercent}%` }}
              />
            </div>
            <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
              {row.original.progressPercent}%
            </span>
          </div>
        ),
      },
      {
        accessorKey: 'updatedAt',
        header: tProjects('columns.updatedAt'),
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {format.dateTime(new Date(row.original.updatedAt), {
              dateStyle: 'medium',
            })}
          </span>
        ),
      },
    ];

    if (canEdit || canDelete) {
      base.push({
        id: 'actions',
        header: tCommon('actions'),
        enableSorting: false,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={tCommon('actions')}
              >
                <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canEdit && (
                <DropdownMenuItem
                  onClick={() => {
                    setEditingProject(row.original);
                    setFormOpen(true);
                  }}
                >
                  <Pencil className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
                  {tProjects('editProject')}
                </DropdownMenuItem>
              )}
              {canDelete && (
                <DropdownMenuItem
                  className="text-rose-600 focus:text-rose-600"
                  onClick={() => setDeletingProject(row.original)}
                >
                  <Trash2 className="mr-2 h-3.5 w-3.5" strokeWidth={1.75} />
                  {tProjects('deleteProject')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      });
    }

    return base;
  }, [canDelete, canEdit, format, tCommon, tProjects]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {tProjects('title')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {tProjects('subtitle')}
          </p>
        </div>

        {canCreate && (
          <Button
            size="sm"
            onClick={() => {
              setEditingProject(null);
              setFormOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            {tProjects('newProject')}
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1">
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  'relative rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="projects-status-pill"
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

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tProjects('searchPlaceholder')}
            className="pl-9"
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        data={items}
        isLoading={projectsQuery.isLoading}
        isError={projectsQuery.isError}
        onRetry={() => void projectsQuery.refetch()}
        emptyTitle={tProjects('emptyTitle')}
        emptyDescription={tProjects('emptyDescription')}
        hasMore={projectsQuery.hasNextPage}
        isLoadingMore={projectsQuery.isFetchingNextPage}
        onLoadMore={() => void projectsQuery.fetchNextPage()}
      />

      <ProjectFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        project={editingProject}
      />

      <ConfirmDialog
        open={deletingProject !== null}
        onOpenChange={(next) => {
          if (!next && !deleteMutation.isPending) {
            setDeletingProject(null);
          }
        }}
        title={tProjects('deleteConfirmTitle')}
        description={tProjects('deleteConfirmDescription', {
          name: deletingProject?.name ?? '',
        })}
        variant="destructive"
        isLoading={deleteMutation.isPending}
        onConfirm={async () => {
          if (deletingProject) {
            await deleteMutation.mutateAsync(deletingProject.id);
          }
        }}
      />
    </div>
  );
}
