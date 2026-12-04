'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
import { Textarea } from '@/components/ui/textarea';
import {
  projectsApi,
  type ProjectStatus,
  type ProjectSummary,
} from '@/lib/api/projects';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import {
  createProjectSchema,
  updateProjectSchema,
  type CreateProjectFormValues,
  type UpdateProjectFormValues,
} from '@/lib/validators/project';

const PROJECT_STATUSES: ProjectStatus[] = [
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
];

export interface ProjectFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project?: ProjectSummary | null;
  onSaved?: (project: ProjectSummary) => void;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

function toIsoDateOrUndefined(value: string | undefined): string | undefined {
  if (!value || !value.trim()) return undefined;
  return new Date(`${value}T00:00:00.000Z`).toISOString();
}

export function ProjectFormModal({
  open,
  onOpenChange,
  project,
  onSaved,
}: ProjectFormModalProps): React.ReactElement {
  const isEdit = Boolean(project);
  const tProjects = useTranslations('projects');
  const tStatus = useTranslations('status');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  const createForm = useForm<CreateProjectFormValues>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      code: '',
      name: '',
      clientOrganization: '',
      description: '',
      startDate: '',
      targetEndDate: '',
    },
  });

  const updateForm = useForm<UpdateProjectFormValues>({
    resolver: zodResolver(updateProjectSchema),
    defaultValues: {
      name: project?.name ?? '',
      status: project?.status ?? 'ACTIVE',
      description: project?.description ?? '',
      targetEndDate: toDateInputValue(project?.targetEndDate),
    },
  });

  React.useEffect(() => {
    if (!open) return;
    if (project) {
      updateForm.reset({
        name: project.name,
        status: project.status,
        description: project.description ?? '',
        targetEndDate: toDateInputValue(project.targetEndDate),
      });
    } else {
      createForm.reset({
        code: '',
        name: '',
        clientOrganization: '',
        description: '',
        startDate: '',
        targetEndDate: '',
      });
    }
  }, [open, project, createForm, updateForm]);

  const createMutation = useMutation({
    mutationFn: (values: CreateProjectFormValues) =>
      projectsApi.create({
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        clientOrganization: values.clientOrganization.trim(),
        description: values.description?.trim() || undefined,
        startDate: toIsoDateOrUndefined(values.startDate),
        targetEndDate: toIsoDateOrUndefined(values.targetEndDate),
      }),
    onSuccess: (created) => {
      toast.success(tProjects('createSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onOpenChange(false);
      onSaved?.(created);
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const updateMutation = useMutation({
    mutationFn: (values: UpdateProjectFormValues) =>
      projectsApi.update((project as ProjectSummary).id, {
        name: values.name.trim(),
        status: values.status,
        description: values.description?.trim() || null,
        targetEndDate: toIsoDateOrUndefined(values.targetEndDate) ?? null,
      }),
    onSuccess: (updated) => {
      toast.success(tProjects('updateSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['projects'] });
      void queryClient.invalidateQueries({ queryKey: ['project', updated.id] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      onOpenChange(false);
      onSaved?.(updated);
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  const translateValidation = (key: string | undefined): string | undefined => {
    if (!key) return undefined;
    if (
      key === 'codeMin' ||
      key === 'codeMax' ||
      key === 'codePattern' ||
      key === 'nameMin' ||
      key === 'nameMax' ||
      key === 'clientMin' ||
      key === 'clientMax'
    ) {
      return tProjects(`validation.${key}`);
    }
    return key;
  };

  return (
    <Modal open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <ModalContent closeLabel={tCommon('close')}>
        <ModalHeader>
          <ModalTitle>
            {isEdit ? tProjects('editTitle') : tProjects('createTitle')}
          </ModalTitle>
          <ModalDescription>
            {isEdit
              ? tProjects('editDescription')
              : tProjects('createDescription')}
          </ModalDescription>
        </ModalHeader>

        {isEdit ? (
          <form
            onSubmit={updateForm.handleSubmit((vals) => updateMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('fields.name')}
              </label>
              <Input
                {...updateForm.register('name')}
                placeholder={tProjects('fields.namePlaceholder')}
                error={translateValidation(updateForm.formState.errors.name?.message)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.status')}
                </label>
                <Select
                  value={updateForm.watch('status')}
                  onValueChange={(val) =>
                    updateForm.setValue('status', val as ProjectStatus)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {tStatus(st)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.targetEndDate')}
                </label>
                <Input type="date" {...updateForm.register('targetEndDate')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('fields.description')}
              </label>
              <Textarea
                {...updateForm.register('description')}
                placeholder={tProjects('fields.descriptionPlaceholder')}
                rows={3}
              />
            </div>

            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" isLoading={isPending}>
                {tCommon('save')}
              </Button>
            </ModalFooter>
          </form>
        ) : (
          <form
            onSubmit={createForm.handleSubmit((vals) => createMutation.mutate(vals))}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.code')}
                </label>
                <Input
                  {...createForm.register('code')}
                  placeholder={tProjects('fields.codePlaceholder')}
                  className="font-mono uppercase"
                  error={translateValidation(createForm.formState.errors.code?.message)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.clientOrganization')}
                </label>
                <Input
                  {...createForm.register('clientOrganization')}
                  placeholder={tProjects('fields.clientPlaceholder')}
                  error={translateValidation(
                    createForm.formState.errors.clientOrganization?.message,
                  )}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('fields.name')}
              </label>
              <Input
                {...createForm.register('name')}
                placeholder={tProjects('fields.namePlaceholder')}
                error={translateValidation(createForm.formState.errors.name?.message)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.startDate')}
                </label>
                <Input type="date" {...createForm.register('startDate')} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tProjects('fields.targetEndDate')}
                </label>
                <Input type="date" {...createForm.register('targetEndDate')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tProjects('fields.description')}
              </label>
              <Textarea
                {...createForm.register('description')}
                placeholder={tProjects('fields.descriptionPlaceholder')}
                rows={3}
              />
            </div>

            <ModalFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                {tCommon('cancel')}
              </Button>
              <Button type="submit" isLoading={isPending}>
                {tCommon('save')}
              </Button>
            </ModalFooter>
          </form>
        )}
      </ModalContent>
    </Modal>
  );
}
