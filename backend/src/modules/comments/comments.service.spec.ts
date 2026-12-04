import { HttpStatus } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AppException } from '../../common/exceptions/app.exception';
import { CommentsService, sanitizeCommentBody } from './comments.service';

describe('sanitizeCommentBody', () => {
  it('strips HTML tags and control characters to prevent XSS', () => {
    const dirty = '<script>alert("xss")</script>  Hello <b>Client</b>!\u0000 ';
    expect(sanitizeCommentBody(dirty)).toBe('alert("xss")  Hello Client!');
  });

  it('returns empty string when input only contains HTML tags', () => {
    expect(sanitizeCommentBody('<img src=x onerror=alert(1)>')).toBe('');
  });
});

describe('CommentsService', () => {
  it('rejects creating comments on APPROVED deliverables with DELIVERABLE_LOCKED', async () => {
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'dlv-1',
                projectId: 'proj-1',
                code: 'DLV-001',
                title: 'UI Kit',
                status: 'APPROVED',
                currentVersion: 1,
                submittedToClientAt: new Date(),
                deletedAt: null,
              },
            ],
          }),
        }),
      }),
    };

    const service = new CommentsService(mockDb as never);

    await expect(
      service.createComment(
        'dlv-1',
        { body: 'Looks great!' },
        { id: 'user-1', email: 'pm@clienthub.local', role: 'PROJECT_MANAGER', fullName: 'PM' },
      ),
    ).rejects.toMatchObject({
      errorCode: 'DELIVERABLE_LOCKED',
      status: HttpStatus.CONFLICT,
    } satisfies Partial<AppException> & { status: number });
  });

  it('blocks CLIENT from viewing comments on internal draft deliverables', async () => {
    const mockDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [
              {
                id: 'dlv-2',
                projectId: 'proj-1',
                status: 'DRAFT',
                submittedToClientAt: null,
                deletedAt: null,
              },
            ],
          }),
        }),
      }),
    };

    const service = new CommentsService(mockDb as never);

    await expect(
      service.listComments(
        'dlv-2',
        {},
        { id: 'client-1', email: 'client@acme.local', role: 'CLIENT', fullName: 'Client' },
      ),
    ).rejects.toMatchObject({
      errorCode: 'FORBIDDEN_DELIVERABLE_VISIBILITY',
      status: HttpStatus.FORBIDDEN,
    });
  });
});
