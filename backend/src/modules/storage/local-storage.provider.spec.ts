import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { afterAll, describe, expect, it } from 'vitest';
import { AppException } from '../../common/exceptions/app.exception';
import type { EnvConfig } from '../../config/env.schema';
import { LocalStorageProvider } from './local-storage.provider';

describe('LocalStorageProvider', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'clienthub-storage-'));
  const mockConfig = {
    get: () => tempDir,
  } as unknown as ConfigService<EnvConfig, true>;

  const provider = new LocalStorageProvider(mockConfig);

  afterAll(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects path traversal keys', () => {
    expect(() => provider.resolveSafePath('../secret.txt')).toThrow(
      AppException,
    );
    expect(() =>
      provider.resolveSafePath('projects/../../etc/passwd'),
    ).toThrow(AppException);
    expect(() => provider.resolveSafePath('/abs/path.png')).toThrow(
      AppException,
    );
    expect(() => provider.resolveSafePath('file\0.png')).toThrow(AppException);
  });

  it('stores, reads, and deletes a file safely', async () => {
    const key = 'projects/p1/deliverables/d1/test-file.txt';
    const content = Buffer.from('hello clienthub', 'utf8');

    const meta = await provider.putObject({
      key,
      buffer: content,
      mimeType: 'text/plain',
    });

    expect(meta.storageKey).toBe(key);
    expect(meta.sizeBytes).toBe(content.byteLength);

    const stream = await provider.getObjectStream(key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    expect(Buffer.concat(chunks).toString('utf8')).toBe('hello clienthub');

    await provider.deleteObject(key);
    await expect(provider.getObjectStream(key)).rejects.toThrow(AppException);
  });
});
