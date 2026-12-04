import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import type { DrizzleDB } from '../../database/database.module';
import { DeliverablesService } from './deliverables.service';

const makeActor = (role: AuthUser['role'], id = 'user-1'): AuthUser => ({
  id,
  email: `${role.toLowerCase()}@clienthub.dev`,
  fullName: `${role} User`,
  role,
});

function createMockDb(options: {
  deliverable: Record<string, unknown> | null;
  version?: Record<string, unknown> | null;
  attachmentCount?: number;
  projectMembers?: { userId: string }[];
}): {
  db: DrizzleDB;
  insertedAuditLogs: unknown[];
  insertedNotifications: unknown[];
  insertedVersions: unknown[];
  insertedComments: unknown[];
  updatedDeliverables: unknown[];
} {
  const insertedAuditLogs: unknown[] = [];
  const insertedNotifications: unknown[] = [];
  const insertedVersions: unknown[] = [];
  const insertedComments: unknown[] = [];
  const updatedDeliverables: unknown[] = [];

  let selectCallIndex = 0;

  const tx = {
    select: vi.fn(() => {
      const idx = selectCallIndex++;
      const chain = {
        from: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn(() => {
          if (idx === 0) {
            return Promise.resolve(
              options.deliverable ? [options.deliverable] : [],
            );
          }
          if (idx === 1) {
            return Promise.resolve(options.version ? [options.version] : []);
          }
          return Promise.resolve([]);
        }),
        for: vi.fn(() =>
          Promise.resolve(options.deliverable ? [options.deliverable] : []),
        ),
        then: (resolve: (val: unknown) => void) => {
          if (idx === 2) {
            resolve([{ count: options.attachmentCount ?? 0 }]);
            return;
          }
          resolve(options.projectMembers ?? []);
        },
      };
      return chain;
    }),
    update: vi.fn(() => ({
      set: vi.fn((payload: unknown) => {
        updatedDeliverables.push(payload);
        return {
          where: vi.fn().mockResolvedValue([]),
        };
      }),
    })),
    insert: vi.fn((table: unknown) => ({
      values: vi.fn((vals: unknown) => {
        const tableObj = table as Record<symbol, string>;
        const name = Object.values(tableObj).find(
          (v) => typeof v === 'string',
        );
        if (name === 'audit_logs' || (Array.isArray(vals) === false && (vals as Record<string, unknown>)?.['action'])) {
          insertedAuditLogs.push(vals);
        } else if (Array.isArray(vals)) {
          insertedNotifications.push(...vals);
        } else if ((vals as Record<string, unknown>)?.['versionNumber']) {
          insertedVersions.push(vals);
        } else if ((vals as Record<string, unknown>)?.['isSystemFeedback']) {
          insertedComments.push(vals);
        }
        return Promise.resolve([]);
      }),
    })),
  };

  const db = {
    transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) => cb(tx)),
  } as unknown as DrizzleDB;

  return {
    db,
    insertedAuditLogs,
    insertedNotifications,
    insertedVersions,
    insertedComments,
    updatedDeliverables,
  };
}

describe('DeliverablesService State Machine', () => {
  const baseDeliverable = {
    id: 'dlv-1',
    projectId: 'prj-1',
    milestoneId: null,
    code: 'DLV-001',
    title: 'Design System',
    description: null,
    status: 'DRAFT',
    currentVersion: 1,
    createdBy: 'member-1',
    assignedTo: 'member-1',
    submittedToClientAt: null,
    approvedAt: null,
    approvedBy: null,
    dueDate: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
  };

  it('rejects any transition when deliverable is already APPROVED (DELIVERABLE_LOCKED)', async () => {
    const { db } = createMockDb({
      deliverable: { ...baseDeliverable, status: 'APPROVED' },
    });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-1',
        { targetStatus: 'DRAFT' },
        makeActor('SUPER_ADMIN'),
      ),
    ).rejects.toMatchObject({ errorCode: 'DELIVERABLE_LOCKED' });
  });

  it('rejects invalid transition DRAFT -> APPROVED (DELIVERABLE_INVALID_TRANSITION)', async () => {
    const { db } = createMockDb({
      deliverable: { ...baseDeliverable, status: 'DRAFT' },
    });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-1',
        { targetStatus: 'APPROVED' },
        makeActor('SUPER_ADMIN'),
      ),
    ).rejects.toMatchObject({ errorCode: 'DELIVERABLE_INVALID_TRANSITION' });
  });

  it('rejects CLIENT attempting to submit DRAFT -> INTERNAL_REVIEW (FORBIDDEN_ROLE)', async () => {
    const { db } = createMockDb({
      deliverable: { ...baseDeliverable, status: 'DRAFT' },
    });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-1',
        { targetStatus: 'INTERNAL_REVIEW' },
        makeActor('CLIENT'),
      ),
    ).rejects.toMatchObject({ errorCode: 'FORBIDDEN_ROLE' });
  });

  it('rejects DRAFT -> INTERNAL_REVIEW when no attachment and no releaseNotes (DELIVERABLE_EMPTY_CONTENT)', async () => {
    const { db } = createMockDb({
      deliverable: { ...baseDeliverable, status: 'DRAFT' },
      version: { id: 'ver-1', releaseNotes: null },
      attachmentCount: 0,
    });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-1',
        { targetStatus: 'INTERNAL_REVIEW' },
        makeActor('MEMBER'),
      ),
    ).rejects.toMatchObject({ errorCode: 'DELIVERABLE_EMPTY_CONTENT' });
  });

  it('requires reason >= 10 chars when transitioning to CHANGES_REQUESTED', async () => {
    const { db } = createMockDb({
      deliverable: { ...baseDeliverable, status: 'CLIENT_REVIEW' },
      version: { id: 'ver-1', releaseNotes: 'v1' },
    });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-1',
        { targetStatus: 'CHANGES_REQUESTED', reason: 'too short' },
        makeActor('CLIENT'),
      ),
    ).rejects.toMatchObject({ errorCode: 'VALIDATION_FAILED' });
  });

  it('increments currentVersion + 1 when transitioning CHANGES_REQUESTED -> DRAFT', async () => {
    const { db, insertedVersions, insertedAuditLogs, updatedDeliverables } =
      createMockDb({
        deliverable: {
          ...baseDeliverable,
          status: 'CHANGES_REQUESTED',
          currentVersion: 1,
        },
        version: { id: 'ver-1', releaseNotes: 'v1' },
        projectMembers: [{ userId: 'pm-1' }],
      });
    const service = new DeliverablesService(db);
    vi.spyOn(service, 'getDeliverable').mockResolvedValue(
      {} as never,
    );

    await service.transition(
      'dlv-1',
      { targetStatus: 'DRAFT', releaseNotes: 'Addressing client feedback' },
      makeActor('MEMBER', 'member-1'),
    );

    expect(updatedDeliverables[0]).toMatchObject({
      status: 'DRAFT',
      currentVersion: 2,
    });
    expect(insertedVersions[0]).toMatchObject({
      versionNumber: 2,
      releaseNotes: 'Addressing client feedback',
    });
    expect(insertedAuditLogs[0]).toMatchObject({
      action: 'DELIVERABLE_VERSION_CREATED',
      beforeState: { status: 'CHANGES_REQUESTED', currentVersion: 1 },
      afterState: { status: 'DRAFT', currentVersion: 2 },
    });
  });
});
