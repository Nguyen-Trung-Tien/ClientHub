'use client';

import {
  type InfiniteData,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { EntityStatus } from '@/components/shared/status-badge';
import type { PaginatedResponse } from '@/lib/api-client';
import {
  deliverablesApi,
  type DeliverableDetail,
  type DeliverableSummary,
} from '@/lib/api/deliverables';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';

export type DeliverableTransitionAction =
  | { type: 'submitInternal'; releaseNotes?: string }
  | { type: 'rejectInternal'; reason: string }
  | { type: 'publishClient'; releaseNotes?: string }
  | { type: 'approve'; approvalNote?: string }
  | { type: 'requestChanges'; reason: string }
  | { type: 'newVersion'; releaseNotes?: string };

const NEXT_STATUS_MAP: Record<
  DeliverableTransitionAction['type'],
  EntityStatus
> = {
  submitInternal: 'INTERNAL_REVIEW',
  rejectInternal: 'DRAFT',
  publishClient: 'CLIENT_REVIEW',
  approve: 'APPROVED',
  requestChanges: 'CHANGES_REQUESTED',
  newVersion: 'DRAFT',
};

interface TransitionMutationContext {
  previousDetail: DeliverableDetail | undefined;
  previousLists: Array<
    [readonly unknown[], InfiniteData<PaginatedResponse<DeliverableSummary>> | undefined]
  >;
}

export function useDeliverableActions(
  deliverableId: string | null,
  onTransitionSuccess?: (updated: DeliverableDetail) => void,
) {
  const tDlv = useTranslations('deliverables');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  return useMutation<
    DeliverableDetail,
    unknown,
    DeliverableTransitionAction,
    TransitionMutationContext
  >({
    mutationFn: async (action) => {
      const id = deliverableId as string;
      switch (action.type) {
        case 'submitInternal':
          return deliverablesApi.submitInternal(id, action.releaseNotes);
        case 'rejectInternal':
          return deliverablesApi.rejectInternal(id, action.reason);
        case 'publishClient':
          return deliverablesApi.publishClient(id, action.releaseNotes);
        case 'approve':
          return deliverablesApi.approve(id, action.approvalNote);
        case 'requestChanges':
          return deliverablesApi.requestChanges(id, action.reason);
        case 'newVersion':
          return deliverablesApi.createNextVersion(id, action.releaseNotes);
      }
    },
    onMutate: async (action) => {
      if (!deliverableId) {
        return { previousDetail: undefined, previousLists: [] };
      }

      const detailKey = ['deliverable', deliverableId] as const;
      await queryClient.cancelQueries({ queryKey: detailKey });
      await queryClient.cancelQueries({ queryKey: ['deliverables'] });

      const previousDetail =
        queryClient.getQueryData<DeliverableDetail>(detailKey);
      const previousLists = queryClient.getQueriesData<
        InfiniteData<PaginatedResponse<DeliverableSummary>>
      >({ queryKey: ['deliverables'] });

      const nextStatus = NEXT_STATUS_MAP[action.type];

      if (previousDetail) {
        queryClient.setQueryData<DeliverableDetail>(detailKey, {
          ...previousDetail,
          status: nextStatus,
          currentVersion:
            action.type === 'newVersion'
              ? previousDetail.currentVersion + 1
              : previousDetail.currentVersion,
        });
      }

      for (const [queryKey, listData] of previousLists) {
        if (!listData) continue;
        queryClient.setQueryData<
          InfiniteData<PaginatedResponse<DeliverableSummary>>
        >(queryKey, {
          ...listData,
          pages: listData.pages.map((page) => ({
            ...page,
            data: page.data.map((item) =>
              item.id === deliverableId
                ? {
                    ...item,
                    status: nextStatus,
                    currentVersion:
                      action.type === 'newVersion'
                        ? item.currentVersion + 1
                        : item.currentVersion,
                  }
                : item,
            ),
          })),
        });
      }

      return { previousDetail, previousLists };
    },
    onError: (err, _action, context) => {
      if (deliverableId && context?.previousDetail) {
        queryClient.setQueryData(
          ['deliverable', deliverableId],
          context.previousDetail,
        );
      }
      if (context?.previousLists) {
        for (const [queryKey, listData] of context.previousLists) {
          queryClient.setQueryData(queryKey, listData);
        }
      }
      toast.error(mapErrorToMessage(err, tErrors));
    },
    onSuccess: (updated) => {
      toast.success(tDlv('actionSuccess'));
      onTransitionSuccess?.(updated);
    },
    onSettled: () => {
      if (deliverableId) {
        void queryClient.invalidateQueries({
          queryKey: ['deliverable', deliverableId],
        });
      }
      void queryClient.invalidateQueries({ queryKey: ['deliverables'] });
      void queryClient.invalidateQueries({ queryKey: ['milestones'] });
      void queryClient.invalidateQueries({ queryKey: ['project'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
  });
}
