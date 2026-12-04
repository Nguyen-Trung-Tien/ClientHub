import crypto from 'node:crypto';
import path from 'node:path';
import { HttpStatus } from '@nestjs/common';
import FileType from 'file-type';
import { AppException } from '../../common/exceptions/app.exception';

const FORBIDDEN_EXTENSIONS = new Set([
  '.exe',
  '.sh',
  '.bat',
  '.cmd',
  '.ps1',
  '.msi',
  '.js',
  '.mjs',
  '.cjs',
  '.html',
  '.htm',
  '.svg',
  '.php',
  '.py',
  '.rb',
]);

const ALLOWED_BINARY_MIMES: Record<string, readonly string[]> = {
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [
    'docx',
  ],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': [
    'xlsx',
  ],
  'application/zip': ['zip', 'fig'],
};

const TEXT_FALLBACK_EXTENSIONS: Record<string, string> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
};

export const INLINE_PREVIEW_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export interface ValidatedFileInfo {
  mimeType: string;
  safeExt: string;
}

/**
 * Validates file content using Magic Bytes (`file-type`) and an explicit allowlist.
 * Rejects dangerous extensions (.exe, .sh, .bat, .js, .html, .svg, etc.) and spoofed MIME types.
 */
export async function validateUploadedFile(
  buffer: Buffer,
  originalFilename: string,
): Promise<ValidatedFileInfo> {
  const ext = path.extname(originalFilename).toLowerCase();

  if (FORBIDDEN_EXTENSIONS.has(ext)) {
    throw new AppException(
      'FILE_TYPE_NOT_ALLOWED',
      HttpStatus.BAD_REQUEST,
      `File extension "${ext}" is not allowed.`,
    );
  }

  if (buffer.byteLength === 0) {
    throw new AppException(
      'VALIDATION_FAILED',
      HttpStatus.BAD_REQUEST,
      'Uploaded file is empty.',
    );
  }

  const detected = await FileType.fromBuffer(buffer);

  if (detected) {
    const allowedExts = ALLOWED_BINARY_MIMES[detected.mime];
    if (!allowedExts) {
      throw new AppException(
        'FILE_TYPE_NOT_ALLOWED',
        HttpStatus.BAD_REQUEST,
        `Detected file type "${detected.mime}" is not allowed.`,
      );
    }

    if (detected.mime === 'application/zip') {
      if (ext !== '.zip' && ext !== '.fig') {
        throw new AppException(
          'FILE_TYPE_NOT_ALLOWED',
          HttpStatus.BAD_REQUEST,
          'ZIP container is only allowed with .zip or .fig extension.',
        );
      }
      return {
        mimeType: detected.mime,
        safeExt: ext.slice(1),
      };
    }

    return {
      mimeType: detected.mime,
      safeExt: allowedExts[0] ?? detected.ext,
    };
  }

  const fallbackMime = TEXT_FALLBACK_EXTENSIONS[ext];
  if (!fallbackMime) {
    throw new AppException(
      'FILE_TYPE_NOT_ALLOWED',
      HttpStatus.BAD_REQUEST,
      'Unable to verify file type against allowlist.',
    );
  }

  if (buffer.includes(0x00)) {
    throw new AppException(
      'FILE_TYPE_NOT_ALLOWED',
      HttpStatus.BAD_REQUEST,
      'Binary null bytes are not allowed in text files.',
    );
  }

  return {
    mimeType: fallbackMime,
    safeExt: ext.slice(1),
  };
}

/**
 * Generates an immutable UUID-based storage key, never using the original filename.
 */
export function buildStorageKey(
  projectId: string,
  deliverableId: string,
  safeExt: string,
): string {
  return `projects/${projectId}/deliverables/${deliverableId}/${crypto.randomUUID()}.${safeExt}`;
}

/**
 * Sanitizes a filename for Content-Disposition headers.
 */
export function sanitizeDownloadFilename(filename: string): string {
  const base = path.basename(filename).replace(/[\r\n"\\]/g, '_');
  return base.length > 0 ? base : 'download';
}
