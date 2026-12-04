'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/dialog';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'destructive';
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'primary',
  isLoading = false,
  onConfirm,
}: ConfirmDialogProps): React.ReactElement {
  const tCommon = useTranslations('common');

  return (
    <Modal open={open} onOpenChange={(next) => !isLoading && onOpenChange(next)}>
      <ModalContent closeLabel={tCommon('close')}>
        <ModalHeader>
          <ModalTitle>{title}</ModalTitle>
          <ModalDescription>{description}</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            {cancelLabel ?? tCommon('cancel')}
          </Button>
          <Button
            variant={variant}
            isLoading={isLoading}
            onClick={() => void onConfirm()}
          >
            {confirmLabel ?? tCommon('confirm')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
