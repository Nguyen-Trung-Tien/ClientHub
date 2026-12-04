'use client';

import * as React from 'react';
import { motion } from 'motion/react';
import { MessageSquare, Pencil, Reply, Send, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useCommentsQuery,
  useCreateCommentMutation,
  useDeleteCommentMutation,
  useUpdateCommentMutation,
} from '@/hooks/use-comments';
import type { CommentDto } from '@/lib/api/comments';
import type { DeliverableVersionItem } from '@/lib/api/deliverables';
import { cn } from '@/lib/utils/cn';
import { useAuthStore } from '@/stores/auth-store';

export interface CommentThreadProps {
  deliverableId: string;
  versions: DeliverableVersionItem[];
  currentVersion: number;
  isLocked: boolean;
}

export function CommentThread({
  deliverableId,
  versions,
  currentVersion,
  isLocked,
}: CommentThreadProps): React.ReactElement {
  const tComments = useTranslations('comments');
  const tRoles = useTranslations('roles');
  const tCommon = useTranslations('common');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);

  const [selectedVersion, setSelectedVersion] = React.useState<number | undefined>(
    undefined,
  );
  const [newBody, setNewBody] = React.useState('');
  const [replyingToId, setReplyingToId] = React.useState<string | null>(null);
  const [replyBody, setReplyBody] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editBody, setEditBody] = React.useState('');

  const commentsQuery = useCommentsQuery(deliverableId, selectedVersion);
  const createMutation = useCreateCommentMutation(deliverableId);
  const updateMutation = useUpdateCommentMutation(deliverableId);
  const deleteMutation = useDeleteCommentMutation(deliverableId);

  const threads = React.useMemo(
    () => commentsQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [commentsQuery.data],
  );

  const handleCreate = (e: React.FormEvent): void => {
    e.preventDefault();
    const trimmed = newBody.trim();
    if (!trimmed || isLocked) {
      return;
    }
    createMutation.mutate(
      {
        body: trimmed,
        versionNumber: selectedVersion ?? currentVersion,
      },
      {
        onSuccess: () => setNewBody(''),
      },
    );
  };

  const handleReply = (parentId: string): void => {
    const trimmed = replyBody.trim();
    if (!trimmed || isLocked) {
      return;
    }
    createMutation.mutate(
      {
        body: trimmed,
        versionNumber: selectedVersion ?? currentVersion,
        parentId,
      },
      {
        onSuccess: () => {
          setReplyBody('');
          setReplyingToId(null);
        },
      },
    );
  };

  const handleUpdate = (commentId: string): void => {
    const trimmed = editBody.trim();
    if (!trimmed || isLocked) {
      return;
    }
    updateMutation.mutate(
      { commentId, body: trimmed },
      {
        onSuccess: () => {
          setEditingId(null);
          setEditBody('');
        },
      },
    );
  };

  const canModify = (comment: CommentDto): boolean =>
    !isLocked &&
    !comment.isSystemFeedback &&
    Boolean(user && (user.id === comment.authorId || user.role === 'SUPER_ADMIN'));

  const renderCommentCard = (comment: CommentDto, isReply = false): React.ReactElement => {
    const isEditing = editingId === comment.id;

    return (
      <div
        key={comment.id}
        className={cn(
          'rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5',
          isReply && 'ml-6 bg-[var(--bg-canvas)]',
          comment.isSystemFeedback && 'border-rose-200 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/20',
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {comment.authorName}
            </span>
            <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
              {tRoles(comment.authorRole)}
            </span>
            {comment.versionNumber !== null && (
              <span className="rounded border border-[var(--border-default)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                v{comment.versionNumber}
              </span>
            )}
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {format.dateTime(new Date(comment.createdAt), {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </span>
          </div>

          {canModify(comment) && !isEditing && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label={tComments('edit')}
                onClick={() => {
                  setEditingId(comment.id);
                  setEditBody(comment.body);
                }}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={tComments('delete')}
                onClick={() => deleteMutation.mutate(comment.id)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {isEditing ? (
          <div className="mt-2 space-y-2">
            <Textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={2}
              maxLength={2000}
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditingId(null);
                  setEditBody('');
                }}
              >
                {tCommon('cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                isLoading={updateMutation.isPending}
                onClick={() => handleUpdate(comment.id)}
              >
                {tCommon('save')}
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-primary)]">
            {comment.body}
          </p>
        )}

        {!isReply && !isLocked && (
          <div className="mt-2 flex items-center">
            <button
              type="button"
              onClick={() =>
                setReplyingToId((prev) => (prev === comment.id ? null : comment.id))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Reply className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tComments('reply')}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare
            className="h-4 w-4 text-[var(--text-secondary)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
            {tComments('title')}
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-0.5">
          <button
            type="button"
            onClick={() => setSelectedVersion(undefined)}
            className={cn(
              'relative rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              selectedVersion === undefined
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {selectedVersion === undefined && (
              <motion.span
                layoutId="comment-version-pill"
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
              />
            )}
            <span className="relative z-10">{tComments('allVersions')}</span>
          </button>

          {versions.map((v) => {
            const isActive = selectedVersion === v.versionNumber;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVersion(v.versionNumber)}
                className={cn(
                  'relative rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors',
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="comment-version-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[var(--bg-surface)] shadow-xs"
                  />
                )}
                <span className="relative z-10">v{v.versionNumber}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!isLocked && (
        <form onSubmit={handleCreate} className="space-y-2">
          <Textarea
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder={tComments('placeholder', {
              version: selectedVersion ?? currentVersion,
            })}
            rows={2}
            maxLength={2000}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              {tComments('targetVersion', {
                version: selectedVersion ?? currentVersion,
              })}
            </span>
            <Button
              type="submit"
              size="sm"
              disabled={!newBody.trim()}
              isLoading={createMutation.isPending}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {tComments('submit')}
            </Button>
          </div>
        </form>
      )}

      {commentsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : threads.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--border-default)] py-6 text-center text-xs text-[var(--text-secondary)]">
          {tComments('empty')}
        </p>
      ) : (
        <div className="space-y-3">
          {threads.map((thread) => (
            <div key={thread.id} className="space-y-2">
              {renderCommentCard(thread, false)}
              {thread.replies.map((reply) => renderCommentCard(reply, true))}
              {replyingToId === thread.id && !isLocked && (
                <div className="ml-6 space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3">
                  <Textarea
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder={tComments('replyPlaceholder')}
                    rows={2}
                    maxLength={2000}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setReplyingToId(null);
                        setReplyBody('');
                      }}
                    >
                      {tCommon('cancel')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!replyBody.trim()}
                      isLoading={createMutation.isPending}
                      onClick={() => handleReply(thread.id)}
                    >
                      {tComments('replySubmit')}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {commentsQuery.hasNextPage && (
            <div className="text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={commentsQuery.isFetchingNextPage}
                onClick={() => void commentsQuery.fetchNextPage()}
              >
                {tCommon('loadMore')}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
