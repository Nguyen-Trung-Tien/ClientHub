'use client';

import * as React from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { ArrowRight, Building2, FolderKanban, Search } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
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
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { projectsApi } from '@/lib/api/projects';
import { cn } from '@/lib/utils/cn';

const STATUS_FILTERS = ['ALL', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const;
const BENTO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export default function ProjectsPage(): React.ReactElement {
  const tProjects = useTranslations('projects');
  const tStatus = useTranslations('status');
  const tCommon = useTranslations('common');
  const format = useFormatter();

  const [statusFilter, setStatusFilter] = React.useState<(typeof STATUS_FILTERS)[number]>('ALL');
  const [search, setSearch] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');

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
      lastPage.meta.hasMore ? (lastPage.meta.nextCursor ?? undefined) : undefined,
  });

  const items = React.useMemo(
    () => projectsQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [projectsQuery.data],
  );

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

      {projectsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={tProjects('emptyTitle')}
          description={tProjects('emptyDescription')}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map((project, index) => (
              <motion.div
                key={project.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.2,
                  delay: Math.min(index, 6) * 0.03,
                  ease: BENTO_EASE,
                }}
              >
                <Link href={`/projects/${project.id}`} className="block h-full">
                  <Card className="h-full transition-colors hover:border-[var(--border-strong)]">
                    <CardHeader className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-[var(--text-secondary)]">
                          {project.code}
                        </span>
                        <StatusBadge status={project.status} />
                      </div>
                      <CardTitle className="truncate">{project.name}</CardTitle>
                      <CardDescription className="line-clamp-2">
                        {project.description ?? project.clientOrganization}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between gap-2 pt-0 text-xs text-[var(--text-secondary)]">
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <Building2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span className="truncate">{project.clientOrganization}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {format.dateTime(new Date(project.updatedAt), {
                          dateStyle: 'short',
                        })}
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    </CardContent>
                  </Card>
                </Link>
              </motion.div>
            ))}
          </div>

          {projectsQuery.hasNextPage && (
            <div className="text-center">
              <Button
                variant="outline"
                isLoading={projectsQuery.isFetchingNextPage}
                onClick={() => void projectsQuery.fetchNextPage()}
              >
                {tCommon('loadMore')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
