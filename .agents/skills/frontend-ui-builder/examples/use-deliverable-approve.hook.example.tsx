import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

interface ApproveInput {
  deliverableId: string;
  projectId: string;
  approvalNote?: string;
}

export function useDeliverableApprove(
  approveApi: (id: string, body: { approvalNote?: string }) => Promise<unknown>,
) {
  const queryClient = useQueryClient();
  const t = useTranslations('deliverables');
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: ({ deliverableId, approvalNote }: ApproveInput) =>
      approveApi(deliverableId, { approvalNote }),
    onSuccess: (_data, variables) => {
      toast.success(t('approveSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['deliverable', variables.deliverableId] });
      void queryClient.invalidateQueries({ queryKey: ['deliverables', variables.projectId] });
    },
    onError: (err: { errorCode?: string }) => {
      const code = err?.errorCode ?? 'INTERNAL_SERVER_ERROR';
      toast.error(tErrors(code));
    },
  });
}
