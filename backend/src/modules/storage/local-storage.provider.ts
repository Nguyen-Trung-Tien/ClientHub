import fs from 'node:fs';
import path from 'node:path';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppException } from '../../common/exceptions/app.exception';
import type { EnvConfig } from '../../config/env.schema';
import type { StorageProvider, StoredFileMeta } from './storage.interface';

@Injectable()
export class LocalStorageProvider implements StorageProvider {
  private readonly baseDir: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    const configuredDir = this.configService.get('STORAGE_LOCAL_DIR', {
      infer: true,
    });
    this.baseDir = path.resolve(configuredDir);
  }

  /**
   * Resolves a storage key safely inside baseDir, preventing Path Traversal.
   */
  resolveSafePath(key: string): string {
    if (!key || key.includes('\0') || path.isAbsolute(key)) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Invalid storage key.',
      );
    }

    const normalized = path.normalize(key);
    if (normalized.startsWith('..') || normalized.includes(`..${path.sep}`)) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Path traversal detected in storage key.',
      );
    }

    const resolved = path.resolve(this.baseDir, normalized);
    const baseWithSep = this.baseDir.endsWith(path.sep)
      ? this.baseDir
      : `${this.baseDir}${path.sep}`;

    if (!resolved.startsWith(baseWithSep)) {
      throw new AppException(
        'VALIDATION_FAILED',
        HttpStatus.BAD_REQUEST,
        'Storage key resolves outside base directory.',
      );
    }

    return resolved;
  }

  async putObject(params: {
    key: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<StoredFileMeta> {
    const targetPath = this.resolveSafePath(params.key);
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.writeFile(targetPath, params.buffer);

    return {
      storageKey: params.key,
      sizeBytes: params.buffer.byteLength,
      mimeType: params.mimeType,
    };
  }

  async getObjectStream(key: string): Promise<NodeJS.ReadableStream> {
    const targetPath = this.resolveSafePath(key);

    try {
      await fs.promises.access(targetPath, fs.constants.R_OK);
    } catch {
      throw new AppException(
        'RESOURCE_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Stored file not found.',
      );
    }

    return fs.createReadStream(targetPath);
  }

  async deleteObject(key: string): Promise<void> {
    const targetPath = this.resolveSafePath(key);
    try {
      await fs.promises.unlink(targetPath);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code !== 'ENOENT') {
        throw error;
      }
    }
  }
}
