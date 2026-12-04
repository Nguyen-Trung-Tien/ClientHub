'use client';

import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FolderKanban,
  Pencil,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { AuditLogsPanel } from '@/components/features/audit-logs/audit-logs-panel';
import { DeliverableDetailDrawer } from '@/components/features/deliverables/deliverable-detail-drawer';
import { MilestonesDeliverablesPanel } from '@/components/features/milestones/milestones-deliverables-panel';
import { ProjectFormModal } from '@/components/features/projects/project-form-modal';
import { ProjectMembersPanel } from '@/components/features/projects/project-members-panel';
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
import { Link } from '@/i18n/navigation';
import { projectsApi } from '@/lib/api/projects';
import { cn } from '@/lib/utils/cn';
import { useAuthStore } from '@/stores/auth-store';

type ProjectTab = 'overview' | 'milestones' | 'members' | 'audit';

export default function ProjectDetailPage(): React.ReactElement {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const projectId = params.projectId;
  const queryDeliverableId = searchParams.get('deliverableId');
  const queryTab = searchParams.get('tab') as ProjectTab | null;

  const tProjects = useTranslations('projects');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);

  const canViewAudit =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';
  const canEditProject =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';

  const [activeTab, setActiveTab] = React.useState<ProjectTab>(
    queryDeliverableId
      ? 'milestones'
      : queryTab && ['overview', 'milestones', 'members', 'audit'].includes(queryTab)
        ? queryTab
        : 'milestones',
  );
  const [selectedDeliverableId, setSelectedDeliverableId] = React.useState<
    string | null
  >(queryDeliverableId);
  const [editProjectOpen, setEditProjectOpen] = React.useState(false);

  React.useEffect(() => {
    if (queryDeliverableId) {
      setSelectedDeliverableId(queryDeliverableId);
      setActiveTab('milestones');
    }
  }, [queryDeliverableId]);

  const projectQuery = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectsApi.getDetail(projectId),
    enabled: Boolean(projectId),
  });

  const tabs = React.useMemo(() => {
    const base: Array<{ id: ProjectTab; label: string }> = [
      { id: 'overview', label: tProjects('tabs.overview') },
      { id: 'milestones', label: tProjects('tabs.milestonesDeliverables') },
      { id: 'members', label: tProjects('tabs.members') },
    ];
    if (canViewAudit) {
      base.push({ id: 'audit', label: tProjects('tabs.auditLog') });
    }
    return base;
  }, [canViewAudit, tProjects]);

  const project = projectQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Button asChild variant="outline" size="icon" className="shrink-0">
            <Link href="/projects" aria-label={tProjects('backToList')}>
              <ArrowLeft
                className="h-4 w-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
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
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {project.progressPercent}%
                </span>
              </div>
              <h1 className="truncate text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                {project.name}
              </h1>
            </div>
          ) : null}
        </div>

        {canEditProject && project && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditProjectOpen(true)}
          >
            <Pencil
              className="mr-1.5 h-3.5 w-3.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {tProjects('editProject')}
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
              <RefreshCw
                className="mr-1.5 h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {tCommon('retry')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 w-fit">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'relative rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="active-tab-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'overview' && project && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {tProjects('overview.progress')}
                    </span>
                    <FolderKanban
                      className="h-4 w-4 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {project.progressPercent}%
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-brand)]"
                      style={{ width: `${project.progressPercent}%` }}
                    />
                  </div>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {tProjects('columns.status')}
                    </span>
                    <CheckCircle2
                      className="h-4 w-4 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {project.approvedDeliverableCount}/{project.deliverableCount}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {tProjects('overview.deliverablesApproved', {
                      approved: project.approvedDeliverableCount,
                      total: project.deliverableCount,
                    })}
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {tProjects('overview.memberCount')}
                    </span>
                    <Users
                      className="h-4 w-4 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                    {project.memberCount}
                  </p>
                  <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                    {project.clientOrganization}
                  </p>
                </Card>

                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      {tProjects('overview.targetEndDate')}
                    </span>
                    <Calendar
                      className="h-4 w-4 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 font-mono text-lg font-semibold tabular-nums text-[var(--text-primary)]">
                    {project.targetEndDate
                      ? format.dateTime(new Date(project.targetEndDate), {
                          dateStyle: 'medium',
                        })
                      : tProjects('overview.noDate')}
                  </p>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>{tProjects('overview.descriptionTitle')}</CardTitle>
                  <CardDescription>{project.clientOrganization}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-secondary)]">
                    {project.description ?? tProjects('overview.noDescription')}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === 'milestones' && (
            <MilestonesDeliverablesPanel
              projectId={projectId}
              onSelectDeliverable={(id) => setSelectedDeliverableId(id)}
            />
          )}

          {activeTab === 'members' && (
            <ProjectMembersPanel projectId={projectId} />
          )}

          {activeTab === 'audit' && canViewAudit && (
            <AuditLogsPanel projectId={projectId} />
          )}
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

      {project && (
        <ProjectFormModal
          open={editProjectOpen}
          onOpenChange={setEditProjectOpen}
          project={project}
        />
      )}
    </div>
  );
}
