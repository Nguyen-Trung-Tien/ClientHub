'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Trash2, UserPlus } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataTable } from '@/components/shared/data-table';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  projectsApi,
  type ProjectMemberItem,
  type ProjectMemberRole,
} from '@/lib/api/projects';
import { usersApi } from '@/lib/api/users';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import { useAuthStore } from '@/stores/auth-store';

const PROJECT_ROLES: ProjectMemberRole[] = [
  'PROJECT_MANAGER',
  'MEMBER',
  'CLIENT',
];

export interface ProjectMembersPanelProps {
  projectId: string;
}

export function ProjectMembersPanel({
  projectId,
}: ProjectMembersPanelProps): React.ReactElement {
  const tProjects = useTranslations('projects');
  const tRoles = useTranslations('roles');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const canManage =
    user?.role === 'SUPER_ADMIN' || user?.role === 'PROJECT_MANAGER';

  const [addOpen, setAddOpen] = React.useState(false);
  const [selectedUserId, setSelectedUserId] = React.useState('');
  const [selectedRole, setSelectedRole] =
    React.useState<ProjectMemberRole>('MEMBER');
  const [memberToRemove, setMemberToRemove] =
    React.useState<ProjectMemberItem | null>(null);

  const membersQuery = useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => projectsApi.listMembers(projectId),
    enabled: Boolean(projectId),
  });

  const usersQuery = useQuery({
    queryKey: ['users', 'for-project-member-picker'],
    queryFn: () => usersApi.list({ limit: 100 }),
    enabled: addOpen && canManage,
  });

  const addMutation = useMutation({
    mutationFn: () =>
      projectsApi.addMember(projectId, {
        userId: selectedUserId,
        projectRole: selectedRole,
      }),
    onSuccess: () => {
      toast.success(tProjects('members.addSuccess'));
      setAddOpen(false);
      setSelectedUserId('');
      setSelectedRole('MEMBER');
      void queryClient.invalidateQueries({
        queryKey: ['project-members', projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) =>
      projectsApi.removeMember(projectId, userId),
    onSuccess: () => {
      toast.success(tProjects('members.removeSuccess'));
      setMemberToRemove(null);
      void queryClient.invalidateQueries({
        queryKey: ['project-members', projectId],
      });
      void queryClient.invalidateQueries({ queryKey: ['project', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const members = React.useMemo(
    () => membersQuery.data ?? [],
    [membersQuery.data],
  );
  const existingUserIds = React.useMemo(
    () => new Set(members.map((m) => m.userId)),
    [members],
  );

  const availableUsers = React.useMemo(
    () =>
      (usersQuery.data?.data ?? []).filter(
        (u) => !existingUserIds.has(u.id) && u.status === 'ACTIVE',
      ),
    [usersQuery.data, existingUserIds],
  );

  const columns = React.useMemo<ColumnDef<ProjectMemberItem>[]>(() => {
    const base: ColumnDef<ProjectMemberItem>[] = [
      {
        accessorKey: 'user.fullName',
        header: tProjects('members.columns.member'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium text-[var(--text-primary)]">
              {row.original.user.fullName}
            </p>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {row.original.user.email}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'projectRole',
        header: tProjects('members.columns.projectRole'),
        cell: ({ row }) => (
          <span className="inline-flex rounded-md border border-[var(--border-default)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)]">
            {tRoles(row.original.projectRole)}
          </span>
        ),
      },
      {
        accessorKey: 'user.role',
        header: tProjects('members.columns.systemRole'),
        cell: ({ row }) => (
          <span className="text-xs text-[var(--text-secondary)]">
            {tRoles(row.original.user.role)}
          </span>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: tProjects('members.columns.joinedAt'),
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {format.dateTime(new Date(row.original.createdAt), {
              dateStyle: 'medium',
            })}
          </span>
        ),
      },
    ];

    if (canManage) {
      base.push({
        id: 'actions',
        header: tCommon('actions'),
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={tCommon('delete')}
            onClick={() => setMemberToRemove(row.original)}
          >
            <Trash2
              className="h-4 w-4 text-[var(--text-muted)] hover:text-rose-600"
              strokeWidth={1.75}
            />
          </Button>
        ),
      });
    }

    return base;
  }, [canManage, format, tCommon, tProjects, tRoles]);

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle>{tProjects('members.title')}</CardTitle>
            <CardDescription>{tProjects('members.description')}</CardDescription>
          </div>
          {canManage && (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <UserPlus className="mr-1.5 h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {tProjects('members.addButton')}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <DataTable
            columns={columns}
            data={members}
            isLoading={membersQuery.isLoading}
            isError={membersQuery.isError}
            onRetry={() => void membersQuery.refetch()}
            emptyTitle={tProjects('members.emptyTitle')}
            emptyDescription={tProjects('members.emptyDescription')}
          />
        </CardContent>
      </Card>

      <Modal
        open={addOpen}
        onOpenChange={(next) => !addMutation.isPending && setAddOpen(next)}
      >
        <ModalContent closeLabel={tCommon('close')}>
          <ModalHeader>
            <ModalTitle>{tProjects('members.addTitle')}</ModalTitle>
            <ModalDescription>
              {tProjects('members.addDescription')}
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('members.selectUser')}
              </label>
              {availableUsers.length === 0 && !usersQuery.isLoading ? (
                <p className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  {tProjects('members.noAvailableUsers')}
                </p>
              ) : (
                <Select value={selectedUserId} onValueChange={setSelectedUserId}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={tProjects('members.selectUserPlaceholder')}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {availableUsers.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('members.projectRole')}
              </label>
              <Select
                value={selectedRole}
                onValueChange={(val) =>
                  setSelectedRole(val as ProjectMemberRole)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROJECT_ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {tRoles(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              disabled={addMutation.isPending}
              onClick={() => setAddOpen(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="button"
              disabled={!selectedUserId}
              isLoading={addMutation.isPending}
              onClick={() => addMutation.mutate()}
            >
              {tCommon('save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <ConfirmDialog
        open={memberToRemove !== null}
        onOpenChange={(next) => {
          if (!next && !removeMutation.isPending) {
            setMemberToRemove(null);
          }
        }}
        title={tProjects('members.removeConfirmTitle')}
        description={tProjects('members.removeConfirmDescription', {
          name: memberToRemove?.user.fullName ?? '',
        })}
        variant="destructive"
        isLoading={removeMutation.isPending}
        onConfirm={async () => {
          if (memberToRemove) {
            await removeMutation.mutateAsync(memberToRemove.userId);
          }
        }}
      />
    </>
  );
}
