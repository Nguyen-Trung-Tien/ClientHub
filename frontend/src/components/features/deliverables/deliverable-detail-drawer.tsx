'use client';

import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  Pencil,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { CommentThread } from '@/components/features/deliverables/comment-thread';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert } from '@/components/ui/alert';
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
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useDeliverableActions } from '@/hooks/use-deliverable-actions';
import {
  deliverablesApi,
  type DeliverableAttachmentItem,
} from '@/lib/api/deliverables';
import { mapErrorToMessage } from '@/lib/utils/error-mapper';
import { useAuthStore } from '@/stores/auth-store';

export interface DeliverableDetailDrawerProps {
  deliverableId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeliverableDetailDrawer({
  deliverableId,
  open,
  onOpenChange,
}: DeliverableDetailDrawerProps): React.ReactElement {
  const tDlv = useTranslations('deliverables');
  const tCommon = useTranslations('common');
  const tErrors = useTranslations('errors');
  const format = useFormatter();
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [confirmApproveOpen, setConfirmApproveOpen] = React.useState(false);
  const [reasonDialogMode, setReasonDialogMode] = React.useState<
    'requestChanges' | 'rejectInternal' | null
  >(null);
  const [reasonText, setReasonText] = React.useState('');

  const [newVersionOpen, setNewVersionOpen] = React.useState(false);
  const [newVersionNotes, setNewVersionNotes] = React.useState('');

  const [editingMetadata, setEditingMetadata] = React.useState(false);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');

  const [attachmentToDelete, setAttachmentToDelete] =
    React.useState<DeliverableAttachmentItem | null>(null);

  const detailQuery = useQuery({
    queryKey: ['deliverable', deliverableId],
    queryFn: () => deliverablesApi.getDetail(deliverableId as string),
    enabled: open && Boolean(deliverableId),
  });

  const transitionMutation = useDeliverableActions(deliverableId, () => {
    setConfirmApproveOpen(false);
    setReasonDialogMode(null);
    setReasonText('');
    setNewVersionOpen(false);
    setNewVersionNotes('');
  });

  const updateMetadataMutation = useMutation({
    mutationFn: () =>
      deliverablesApi.update(deliverableId as string, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
      }),
    onSuccess: () => {
      toast.success(tDlv('updateSuccess'));
      setEditingMetadata(false);
      void queryClient.invalidateQueries({
        queryKey: ['deliverable', deliverableId],
      });
      void queryClient.invalidateQueries({ queryKey: ['deliverables'] });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const uploadAttachmentMutation = useMutation({
    mutationFn: (file: File) =>
      deliverablesApi.uploadAttachment(deliverableId as string, file),
    onSuccess: () => {
      toast.success(tDlv('uploadSuccess'));
      void queryClient.invalidateQueries({
        queryKey: ['deliverable', deliverableId],
      });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const deleteAttachmentMutation = useMutation({
    mutationFn: (attachmentId: string) =>
      deliverablesApi.deleteAttachment(attachmentId),
    onSuccess: () => {
      toast.success(tDlv('deleteAttachmentSuccess'));
      setAttachmentToDelete(null);
      void queryClient.invalidateQueries({
        queryKey: ['deliverable', deliverableId],
      });
    },
    onError: (err) => {
      toast.error(mapErrorToMessage(err, tErrors));
    },
  });

  const dlv = detailQuery.data;
  const role = user?.role;
  const isInternalStaff =
    role === 'SUPER_ADMIN' || role === 'PROJECT_MANAGER' || role === 'MEMBER';
  const isPmOrAdmin = role === 'SUPER_ADMIN' || role === 'PROJECT_MANAGER';
  const isClientOrAdmin = role === 'CLIENT' || role === 'SUPER_ADMIN';
  const canEditDraft = Boolean(dlv && dlv.status === 'DRAFT' && isInternalStaff);

  React.useEffect(() => {
    if (dlv && editingMetadata) {
      setEditTitle(dlv.title);
      setEditDescription(dlv.description ?? '');
    }
  }, [dlv, editingMetadata]);

  React.useEffect(() => {
    if (!open) {
      setEditingMetadata(false);
    }
  }, [open]);

  const handleFileSelected = (
    event: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const file = event.target.files?.[0];
    if (file) {
      uploadAttachmentMutation.mutate(file);
    }
    event.target.value = '';
  };

  return (
    <>
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          closeLabel={tCommon('close')}
          className="max-w-2xl p-0"
        >
          <div className="border-b border-[var(--border-default)] px-6 py-4 pr-12">
            {detailQuery.isLoading || !dlv ? (
              <div className="space-y-2">
                <DrawerTitle className="sr-only">
                  {tDlv('detailTitle')}
                </DrawerTitle>
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-6 w-64" />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--text-secondary)]">
                    {dlv.code}
                  </span>
                  <span className="rounded border border-[var(--border-default)] px-2 py-0.5 font-mono text-xs text-[var(--text-secondary)]">
                    v{dlv.currentVersion}
                  </span>
                  <StatusBadge status={dlv.status} />
                  {canEditDraft && !editingMetadata && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditTitle(dlv.title);
                        setEditDescription(dlv.description ?? '');
                        setEditingMetadata(true);
                      }}
                    >
                      <Pencil
                        className="mr-1 h-3.5 w-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      {tDlv('editMetadata')}
                    </Button>
                  )}
                </div>

                {editingMetadata ? (
                  <div className="space-y-2.5 pt-1">
                    <DrawerTitle className="sr-only">{dlv.title}</DrawerTitle>
                    <Input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder={tDlv('titlePlaceholder')}
                      maxLength={200}
                    />
                    <Textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder={tDlv('descriptionPlaceholder')}
                      rows={2}
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={editTitle.trim().length < 3}
                        isLoading={updateMetadataMutation.isPending}
                        onClick={() => updateMetadataMutation.mutate()}
                      >
                        {tDlv('saveMetadata')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={updateMetadataMutation.isPending}
                        onClick={() => setEditingMetadata(false)}
                      >
                        {tCommon('cancel')}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <DrawerTitle className="text-lg font-semibold text-[var(--text-primary)]">
                      {dlv.title}
                    </DrawerTitle>
                    {dlv.description && (
                      <DrawerDescription className="text-sm text-[var(--text-secondary)]">
                        {dlv.description}
                      </DrawerDescription>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {detailQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-32 w-full rounded-xl" />
              </div>
            ) : dlv ? (
              <>
                {dlv.status === 'APPROVED' && (
                  <Alert variant="success" title={tDlv('lockedTitle')}>
                    {tDlv('lockedBanner')}
                  </Alert>
                )}

                {/* State Machine Action Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  {dlv.status === 'DRAFT' && isInternalStaff && (
                    <>
                      <Button
                        size="sm"
                        isLoading={transitionMutation.isPending}
                        onClick={() =>
                          transitionMutation.mutate({ type: 'submitInternal' })
                        }
                      >
                        <Send
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {tDlv('submitInternal')}
                      </Button>

                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={handleFileSelected}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={uploadAttachmentMutation.isPending}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {uploadAttachmentMutation.isPending
                          ? tDlv('uploadingAttachment')
                          : tDlv('uploadAttachment')}
                      </Button>
                    </>
                  )}

                  {dlv.status === 'INTERNAL_REVIEW' && isPmOrAdmin && (
                    <>
                      <Button
                        size="sm"
                        isLoading={transitionMutation.isPending}
                        onClick={() =>
                          transitionMutation.mutate({ type: 'publishClient' })
                        }
                      >
                        <Send
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {tDlv('publishClient')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={transitionMutation.isPending}
                        onClick={() => setReasonDialogMode('rejectInternal')}
                      >
                        <RotateCcw
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {tDlv('rejectInternal')}
                      </Button>
                    </>
                  )}

                  {dlv.status === 'CLIENT_REVIEW' && isClientOrAdmin && (
                    <>
                      <Button
                        size="sm"
                        disabled={transitionMutation.isPending}
                        onClick={() => setConfirmApproveOpen(true)}
                      >
                        <CheckCircle2
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {tDlv('approve')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={transitionMutation.isPending}
                        onClick={() => setReasonDialogMode('requestChanges')}
                      >
                        <XCircle
                          className="mr-1.5 h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        {tDlv('requestChanges')}
                      </Button>
                    </>
                  )}

                  {dlv.status === 'CHANGES_REQUESTED' && isInternalStaff && (
                    <Button
                      size="sm"
                      disabled={transitionMutation.isPending}
                      onClick={() => setNewVersionOpen(true)}
                    >
                      <GitBranch
                        className="mr-1.5 h-3.5 w-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      {tDlv('newVersion')}
                    </Button>
                  )}
                </div>

                {/* Versions & Attachments */}
                <section className="space-y-3">
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {tDlv('versionsHeading')}
                  </h4>
                  <div className="space-y-2.5">
                    {dlv.versions.map((ver) => {
                      const versionFiles = dlv.attachments.filter(
                        (a) => a.versionId === ver.id,
                      );
                      const isCurrentDraftVersion =
                        canEditDraft && ver.versionNumber === dlv.currentVersion;

                      return (
                        <div
                          key={ver.id}
                          className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                              v{ver.versionNumber}
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                              {format.dateTime(new Date(ver.createdAt), {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </span>
                          </div>
                          {ver.releaseNotes && (
                            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                              {ver.releaseNotes}
                            </p>
                          )}
                          {ver.clientFeedback && (
                            <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                              {ver.clientFeedback}
                            </p>
                          )}
                          {versionFiles.length > 0 ? (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {versionFiles.map((file) => (
                                <div
                                  key={file.id}
                                  className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                                >
                                  <a
                                    href={`/api/v1/attachments/${file.id}/download`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-w-0 items-center gap-1.5 hover:underline"
                                  >
                                    <FileText
                                      className="h-3.5 w-3.5 shrink-0"
                                      strokeWidth={1.75}
                                    />
                                    <span className="max-w-[14rem] truncate">
                                      {file.originalFilename}
                                    </span>
                                    <Download
                                      className="h-3 w-3 shrink-0 text-[var(--text-muted)]"
                                      strokeWidth={1.75}
                                    />
                                  </a>
                                  {isCurrentDraftVersion && (
                                    <button
                                      type="button"
                                      aria-label={tCommon('delete')}
                                      onClick={() =>
                                        setAttachmentToDelete(file)
                                      }
                                      className="ml-1 rounded p-0.5 text-[var(--text-muted)] hover:text-rose-600"
                                    >
                                      <Trash2
                                        className="h-3 w-3"
                                        strokeWidth={1.75}
                                      />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {tDlv('noAttachments')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Version-scoped Comment Thread */}
                <div className="border-t border-[var(--border-default)] pt-5">
                  <CommentThread
                    deliverableId={dlv.id}
                    versions={dlv.versions}
                    currentVersion={dlv.currentVersion}
                    isLocked={dlv.status === 'APPROVED'}
                  />
                </div>
              </>
            ) : null}
          </div>
        </DrawerContent>
      </Drawer>

      <ConfirmDialog
        open={confirmApproveOpen}
        onOpenChange={setConfirmApproveOpen}
        title={tDlv('approveConfirmTitle')}
        description={tDlv('approveConfirmDescription')}
        confirmLabel={tDlv('approve')}
        isLoading={transitionMutation.isPending}
        onConfirm={() => transitionMutation.mutate({ type: 'approve' })}
      />

      <ConfirmDialog
        open={attachmentToDelete !== null}
        onOpenChange={(next) => {
          if (!next && !deleteAttachmentMutation.isPending) {
            setAttachmentToDelete(null);
          }
        }}
        title={tDlv('deleteAttachmentTitle')}
        description={tDlv('deleteAttachmentDescription', {
          name: attachmentToDelete?.originalFilename ?? '',
        })}
        variant="destructive"
        isLoading={deleteAttachmentMutation.isPending}
        onConfirm={async () => {
          if (attachmentToDelete) {
            await deleteAttachmentMutation.mutateAsync(attachmentToDelete.id);
          }
        }}
      />

      <Modal
        open={newVersionOpen}
        onOpenChange={(next) => {
          if (!transitionMutation.isPending && !next) {
            setNewVersionOpen(false);
            setNewVersionNotes('');
          }
        }}
      >
        <ModalContent closeLabel={tCommon('close')}>
          <ModalHeader>
            <ModalTitle>
              {tDlv('newVersionTitle', {
                version: (dlv?.currentVersion ?? 1) + 1,
              })}
            </ModalTitle>
            <ModalDescription>{tDlv('newVersionDescription')}</ModalDescription>
          </ModalHeader>
          <Textarea
            value={newVersionNotes}
            onChange={(e) => setNewVersionNotes(e.target.value)}
            placeholder={tDlv('releaseNotesPlaceholder')}
            rows={3}
          />
          <ModalFooter>
            <Button
              variant="outline"
              disabled={transitionMutation.isPending}
              onClick={() => {
                setNewVersionOpen(false);
                setNewVersionNotes('');
              }}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              isLoading={transitionMutation.isPending}
              onClick={() =>
                transitionMutation.mutate({
                  type: 'newVersion',
                  releaseNotes: newVersionNotes.trim() || undefined,
                })
              }
            >
              {tCommon('confirm')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        open={reasonDialogMode !== null}
        onOpenChange={(next) => {
          if (!transitionMutation.isPending && !next) {
            setReasonDialogMode(null);
            setReasonText('');
          }
        }}
      >
        <ModalContent closeLabel={tCommon('close')}>
          <ModalHeader>
            <ModalTitle>
              {reasonDialogMode === 'requestChanges'
                ? tDlv('requestChanges')
                : tDlv('rejectInternal')}
            </ModalTitle>
            <ModalDescription>{tDlv('reasonDescription')}</ModalDescription>
          </ModalHeader>
          <Textarea
            value={reasonText}
            onChange={(e) => setReasonText(e.target.value)}
            placeholder={tDlv('reasonPlaceholder')}
            rows={3}
            maxLength={2000}
          />
          <ModalFooter>
            <Button
              variant="outline"
              disabled={transitionMutation.isPending}
              onClick={() => {
                setReasonDialogMode(null);
                setReasonText('');
              }}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={reasonText.trim().length < 10}
              isLoading={transitionMutation.isPending}
              onClick={() => {
                if (!reasonDialogMode) {
                  return;
                }
                transitionMutation.mutate({
                  type: reasonDialogMode,
                  reason: reasonText.trim(),
                });
              }}
            >
              {tCommon('confirm')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
