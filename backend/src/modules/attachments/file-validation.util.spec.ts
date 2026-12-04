import { describe, expect, it } from 'vitest';
import { AppException } from '../../common/exceptions/app.exception';
import { validateUploadedFile } from './file-validation.util';

describe('validateUploadedFile', () => {
  it('accepts a valid PNG magic bytes header', async () => {
    // 8-byte PNG signature + 4-byte length + 4-byte 'IHDR' + 13-byte IHDR data
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00,
    ]);
    const result = await validateUploadedFile(pngHeader, 'mockup.png');
    expect(result).toEqual({ mimeType: 'image/png', safeExt: 'png' });
  });

  it('accepts a valid PDF magic bytes header', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.7\n1 0 obj\n', 'utf8');
    const result = await validateUploadedFile(pdfBuffer, 'spec.pdf');
    expect(result).toEqual({ mimeType: 'application/pdf', safeExt: 'pdf' });
  });

  it('rejects forbidden extensions like .svg and .exe even with valid content', async () => {
    const svgBuffer = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>');
    await expect(
      validateUploadedFile(svgBuffer, 'icon.svg'),
    ).rejects.toMatchObject({ errorCode: 'FILE_TYPE_NOT_ALLOWED' });

    const mzExeDisguised = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
    await expect(
      validateUploadedFile(mzExeDisguised, 'evil.png'),
    ).rejects.toThrow(AppException);
  });

  it('rejects text files containing null bytes', async () => {
    const buf = Buffer.from([0x61, 0x62, 0x00, 0x63]);
    await expect(validateUploadedFile(buf, 'notes.txt')).rejects.toMatchObject({
      errorCode: 'FILE_TYPE_NOT_ALLOWED',
    });
  });

  it('accepts clean UTF-8 markdown files', async () => {
    const buf = Buffer.from('# Release Notes\n- Fixed header\n', 'utf8');
    const result = await validateUploadedFile(buf, 'readme.md');
    expect(result).toEqual({ mimeType: 'text/markdown', safeExt: 'md' });
  });
});
