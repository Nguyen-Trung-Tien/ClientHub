'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { PaginatedResponse } from '@/lib/api-client';
import { commentsApi, type CommentThreadDto } from '@/lib/api/comments';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';

type CommentsInfiniteData = InfiniteData<
  PaginatedResponse<CommentThreadDto>,
  string | undefined
>;

export function useCommentsQuery(
  deliverableId: string | null,
  versionNumber?: number,
) {
  return useInfiniteQuery({
    queryKey: ['comments', deliverableId, { versionNumber }],
    enabled: Boolean(deliverableId),
    queryFn: ({ pageParam }) =>
      commentsApi.list(deliverableId as string, {
        cursor: pageParam,
        limit: 20,
        versionNumber,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasMore ? (lastPage.meta.nextCursor ?? undefined) : undefined,
  });
}

export function useCreateCommentMutation(deliverableId: string) {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: (payload: {
      body: string;
      versionId?: string;
      versionNumber?: number;
      parentId?: string;
    }) => commentsApi.create(deliverableId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['comments', deliverableId],
      });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });
}

export function useUpdateCommentMutation(deliverableId: string) {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: ({ commentId, body }: { commentId: string; body: string }) =>
      commentsApi.update(commentId, body),
    onMutate: async ({ commentId, body }) => {
      await queryClient.cancelQueries({ queryKey: ['comments', deliverableId] });
      const previous = queryClient.getQueriesData<CommentsInfiniteData>({
        queryKey: ['comments', deliverableId],
      });

      for (const [key, snapshot] of previous) {
        if (!snapshot) {
          continue;
        }
        const nextPages = snapshot.pages.map((page) => ({
          ...page,
          data: page.data.map((thread) => ({
            ...thread,
            body: thread.id === commentId ? body : thread.body,
            replies: thread.replies.map((reply) =>
              reply.id === commentId ? { ...reply, body } : reply,
            ),
          })),
        }));
        queryClient.setQueryData<CommentsInfiniteData>(key, {
          ...snapshot,
          pages: nextPages,
        });
      }

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        for (const [key, snapshot] of context.previous) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(mapErrorToMessage(err, tErrors));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: ['comments', deliverableId],
      });
    },
  });
}

export function useDeleteCommentMutation(deliverableId: string) {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  return useMutation({
    mutationFn: (commentId: string) => commentsApi.remove(commentId),
    onMutate: async (commentId) => {
      await queryClient.cancelQueries({ queryKey: ['comments', deliverableId] });
      const previous = queryClient.getQueriesData<CommentsInfiniteData>({
        queryKey: ['comments', deliverableId],
      });

      for (const [key, snapshot] of previous) {
        if (!snapshot) {
          continue;
        }
        const nextPages = snapshot.pages.map((page) => ({
          ...page,
          data: page.data
            .filter((thread) => thread.id !== commentId)
            .map((thread) => ({
              ...thread,
              replies: thread.replies.filter((reply) => reply.id !== commentId),
            })),
        }));
        queryClient.setQueryData<CommentsInfiniteData>(key, {
          ...snapshot,
          pages: nextPages,
        });
      }

      return { previous };
    },
    onError: (err, _id, context) => {
      if (context?.previous) {
        for (const [key, snapshot] of context.previous) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      toast.error(mapErrorToMessage(err, tErrors));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: ['comments', deliverableId],
      });
    },
  });
}
