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
  type MilestoneItem,
  type MilestoneStatus,
} from '@/lib/api/projects';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import {
  milestoneSchema,
  type MilestoneFormValues,
} from '@/lib/validators/project';

const MILESTONE_STATUSES: MilestoneStatus[] = [
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
];

export interface MilestoneFormModalProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  milestone?: MilestoneItem | null;
}

function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function MilestoneFormModal({
  projectId,
  open,
  onOpenChange,
  milestone,
}: MilestoneFormModalProps): React.ReactElement {
  const isEdit = Boolean(milestone);
  const tMilestones = useTranslations('milestones');
  const tStatus = useTranslations('status');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  const form = useForm<MilestoneFormValues>({
    resolver: zodResolver(milestoneSchema),
    defaultValues: {
      title: '',
      description: '',
      status: 'PLANNED',
      dueDate: '',
      sortOrder: 0,
    },
  });

  React.useEffect(() => {
    if (!open) return;
    if (milestone) {
      form.reset({
        title: milestone.title,
        description: milestone.description ?? '',
        status: milestone.status,
        dueDate: toDateInputValue(milestone.dueDate),
        sortOrder: milestone.sortOrder,
      });
    } else {
      form.reset({
        title: '',
        description: '',
        status: 'PLANNED',
        dueDate: '',
        sortOrder: 0,
      });
    }
  }, [open, milestone, form]);

  const mutation = useMutation({
    mutationFn: async (values: MilestoneFormValues) => {
      const dueDateIso = values.dueDate?.trim()
        ? new Date(`${values.dueDate}T00:00:00.000Z`).toISOString()
        : undefined;

      if (milestone) {
        return projectsApi.updateMilestone(milestone.id, {
          title: values.title.trim(),
          description: values.description?.trim() || null,
          status: values.status,
          dueDate: dueDateIso ?? null,
          sortOrder: values.sortOrder,
        });
      }
      return projectsApi.createMilestone(projectId, {
        title: values.title.trim(),
        description: values.description?.trim() || undefined,
        dueDate: dueDateIso,
        sortOrder: values.sortOrder,
      });
    },
    onSuccess: () => {
      toast.success(
        isEdit ? tMilestones('updateSuccess') : tMilestones('createSuccess'),
      );
      void queryClient.invalidateQueries({ queryKey: ['milestones', projectId] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      onOpenChange(false);
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const titleError = form.formState.errors.title?.message;
  const translatedTitleError =
    titleError === 'titleMin' || titleError === 'titleMax'
      ? tMilestones(`validation.${titleError}`)
      : titleError;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => !mutation.isPending && onOpenChange(next)}
    >
      <ModalContent closeLabel={tCommon('close')}>
        <ModalHeader>
          <ModalTitle>
            {isEdit ? tMilestones('editTitle') : tMilestones('createTitle')}
          </ModalTitle>
          <ModalDescription>
            {isEdit
              ? tMilestones('editDescription')
              : tMilestones('createDescription')}
          </ModalDescription>
        </ModalHeader>

        <form
          onSubmit={form.handleSubmit((vals) => mutation.mutate(vals))}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {tMilestones('fields.title')}
            </label>
            <Input
              {...form.register('title')}
              placeholder={tMilestones('fields.titlePlaceholder')}
              error={translatedTitleError}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {isEdit && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  {tMilestones('fields.status')}
                </label>
                <Select
                  value={form.watch('status') ?? 'PLANNED'}
                  onValueChange={(val) =>
                    form.setValue('status', val as MilestoneStatus)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MILESTONE_STATUSES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {tStatus(st)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tMilestones('fields.dueDate')}
              </label>
              <Input type="date" {...form.register('dueDate')} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {tMilestones('fields.sortOrder')}
              </label>
              <Input type="number" min={0} {...form.register('sortOrder')} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              {tMilestones('fields.description')}
            </label>
            <Textarea
              {...form.register('description')}
              placeholder={tMilestones('fields.descriptionPlaceholder')}
              rows={3}
            />
          </div>

          <ModalFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => onOpenChange(false)}
            >
              {tCommon('cancel')}
            </Button>
            <Button type="submit" isLoading={mutation.isPending}>
              {tCommon('save')}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
