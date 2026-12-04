import crypto from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import type { EnvConfig } from '../../config/env.schema';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  auditLogs,
  deliverableAttachments,
  deliverableVersions,
  deliverables,
} from '../../database/schema';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from '../storage/storage.interface';
import {
  buildStorageKey,
  INLINE_PREVIEW_MIMES,
  sanitizeDownloadFilename,
  validateUploadedFile,
} from './file-validation.util';

export interface AttachmentDto {
  id: string;
  deliverableId: string;
  versionId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: Date;
}

export interface DownloadAttachmentResult {
  stream: NodeJS.ReadableStream;
  mimeType: string;
  filename: string;
  disposition: 'inline' | 'attachment';
  sizeBytes: number;
}

@Injectable()
export class AttachmentsService {
  private readonly maxFileSizeBytes: number;

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDB,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {
    this.maxFileSizeBytes = this.configService.get('MAX_FILE_SIZE_BYTES', {
      infer: true,
    });
  }

  async uploadAttachment(params: {
    deliverableId: string;
    buffer: Buffer;
    originalFilename: string;
    actor: AuthUser;
    ipAddress?: string | null;
  }): Promise<AttachmentDto> {
    const { deliverableId, buffer, originalFilename, actor, ipAddress } = params;

    if (buffer.byteLength > this.maxFileSizeBytes) {
      throw new AppException(
        'FILE_TOO_LARGE',
        HttpStatus.PAYLOAD_TOO_LARGE,
        `File size exceeds the ${this.maxFileSizeBytes} bytes limit.`,
      );
    }

    const validated = await validateUploadedFile(buffer, originalFilename);

    const [deliverable] = await this.db
      .select()
      .from(deliverables)
      .where(
        and(eq(deliverables.id, deliverableId), isNull(deliverables.deletedAt)),
      )
      .limit(1);

    if (!deliverable) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Deliverable not found.',
      );
    }

    if (deliverable.status === 'APPROVED') {
      throw new AppException(
        'DELIVERABLE_LOCKED',
        HttpStatus.CONFLICT,
        'Deliverable is approved and locked for modifications.',
        { deliverableId, currentStatus: deliverable.status },
      );
    }

    const canUpload =
      actor.role === 'SUPER_ADMIN'
        ? deliverable.status === 'DRAFT' ||
          deliverable.status === 'INTERNAL_REVIEW'
        : actor.role === 'PROJECT_MANAGER'
          ? deliverable.status === 'DRAFT' ||
            deliverable.status === 'INTERNAL_REVIEW'
          : actor.role === 'MEMBER'
            ? deliverable.status === 'DRAFT'
            : false;

    if (!canUpload) {
      throw new AppException(
        'DELIVERABLE_INVALID_TRANSITION',
        HttpStatus.CONFLICT,
        `Cannot upload attachments while deliverable is in ${deliverable.status} status.`,
        { deliverableId, currentStatus: deliverable.status },
      );
    }

    const [currentVersion] = await this.db
      .select()
      .from(deliverableVersions)
      .where(
        and(
          eq(deliverableVersions.deliverableId, deliverableId),
          eq(deliverableVersions.versionNumber, deliverable.currentVersion),
        ),
      )
      .orderBy(desc(deliverableVersions.versionNumber))
      .limit(1);

    if (!currentVersion) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Current deliverable version not found.',
      );
    }

    const storageKey = buildStorageKey(
      deliverable.projectId,
      deliverableId,
      validated.safeExt,
    );

    const stored = await this.storage.putObject({
      key: storageKey,
      buffer,
      mimeType: validated.mimeType,
    });

    try {
      const attachment = await this.db.transaction(async (tx) => {
        const attachmentId = crypto.randomUUID();
        const [inserted] = await tx
          .insert(deliverableAttachments)
          .values({
            id: attachmentId,
            deliverableId,
            versionId: currentVersion.id,
            originalFilename: sanitizeDownloadFilename(originalFilename),
            storageKey: stored.storageKey,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            uploadedBy: actor.id,
          })
          .returning();

        if (!inserted) {
          throw new Error('Failed to insert deliverable attachment.');
        }

        await tx.insert(auditLogs).values({
          id: crypto.randomUUID(),
          projectId: deliverable.projectId,
          actorId: actor.id,
          action: 'ATTACHMENT_UPLOADED',
          entityType: 'DELIVERABLE',
          entityId: deliverableId,
          beforeState: null,
          afterState: {
            attachmentId: inserted.id,
            versionId: currentVersion.id,
            mimeType: inserted.mimeType,
            sizeBytes: inserted.sizeBytes,
          },
          ipAddress: ipAddress ?? null,
        });

        return inserted;
      });

      return {
        id: attachment.id,
        deliverableId: attachment.deliverableId,
        versionId: attachment.versionId,
        originalFilename: attachment.originalFilename,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        uploadedBy: attachment.uploadedBy,
        createdAt: attachment.createdAt,
      };
    } catch (error) {
      await this.storage.deleteObject(stored.storageKey);
      throw error;
    }
  }

  async downloadAttachment(params: {
    attachmentId: string;
    disposition?: 'inline' | 'attachment';
    actor: AuthUser;
  }): Promise<DownloadAttachmentResult> {
    const { attachmentId, disposition = 'attachment', actor } = params;

    const [row] = await this.db
      .select({
        attachment: deliverableAttachments,
        deliverableStatus: deliverables.status,
        deliverableVersion: deliverables.currentVersion,
        submittedToClientAt: deliverables.submittedToClientAt,
      })
      .from(deliverableAttachments)
      .innerJoin(
        deliverables,
        eq(deliverableAttachments.deliverableId, deliverables.id),
      )
      .where(
        and(
          eq(deliverableAttachments.id, attachmentId),
          isNull(deliverableAttachments.deletedAt),
          isNull(deliverables.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Attachment not found.',
      );
    }

    if (
      actor.role === 'CLIENT' &&
      row.submittedToClientAt === null &&
      (row.deliverableStatus === 'DRAFT' ||
        row.deliverableStatus === 'INTERNAL_REVIEW')
    ) {
      throw new AppException(
        'FORBIDDEN_DELIVERABLE_VISIBILITY',
        HttpStatus.FORBIDDEN,
        'Clients cannot access internal draft attachments.',
      );
    }

    const stream = await this.storage.getObjectStream(row.attachment.storageKey);
    const resolvedDisposition =
      disposition === 'inline' &&
      INLINE_PREVIEW_MIMES.has(row.attachment.mimeType)
        ? 'inline'
        : 'attachment';

    return {
      stream,
      mimeType: row.attachment.mimeType,
      filename: sanitizeDownloadFilename(row.attachment.originalFilename),
      disposition: resolvedDisposition,
      sizeBytes: row.attachment.sizeBytes,
    };
  }

  async deleteAttachment(params: {
    attachmentId: string;
    actor: AuthUser;
    ipAddress?: string | null;
  }): Promise<{ deleted: true }> {
    const { attachmentId, actor, ipAddress } = params;

    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          attachment: deliverableAttachments,
          deliverableStatus: deliverables.status,
          projectId: deliverables.projectId,
        })
        .from(deliverableAttachments)
        .innerJoin(
          deliverables,
          eq(deliverableAttachments.deliverableId, deliverables.id),
        )
        .where(
          and(
            eq(deliverableAttachments.id, attachmentId),
            isNull(deliverableAttachments.deletedAt),
            isNull(deliverables.deletedAt),
          ),
        )
        .limit(1);

      if (!row) {
        throw new AppException(
          'RESOURCE_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Attachment not found.',
        );
      }

      if (row.deliverableStatus === 'APPROVED') {
        throw new AppException(
          'DELIVERABLE_LOCKED',
          HttpStatus.CONFLICT,
          'Deliverable is approved and locked for modifications.',
        );
      }

      if (row.deliverableStatus !== 'DRAFT') {
        throw new AppException(
          'DELIVERABLE_INVALID_TRANSITION',
          HttpStatus.CONFLICT,
          'Attachments can only be deleted while deliverable is in DRAFT status.',
        );
      }

      await tx
        .update(deliverableAttachments)
        .set({ deletedAt: new Date() })
        .where(eq(deliverableAttachments.id, attachmentId));

      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        projectId: row.projectId,
        actorId: actor.id,
        action: 'ATTACHMENT_DELETED',
        entityType: 'DELIVERABLE',
        entityId: row.attachment.deliverableId,
        beforeState: {
          attachmentId: row.attachment.id,
          originalFilename: row.attachment.originalFilename,
        },
        afterState: null,
        ipAddress: ipAddress ?? null,
      });
    });

    return { deleted: true };
  }
}
