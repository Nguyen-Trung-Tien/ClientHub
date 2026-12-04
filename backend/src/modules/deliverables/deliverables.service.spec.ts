import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import type { DrizzleDB } from '../../database/database.module';
import {
  deliverableAttachments,
  deliverableVersions,
  deliverables,
  projectMembers,
} from '../../database/schema';
import type { DeliverableStatus, UserRole } from '../../database/schema/enums';
import { DeliverablesService } from './deliverables.service';

const makeActor = (role: UserRole, id = 'user-1'): AuthUser => ({
  id,
  email: `${role.toLowerCase()}@clienthub.dev`,
  fullName: `${role} User`,
  role,
});

function createMockDb(options: {
  deliverable: Record<string, unknown> | null;
  version?: Record<string, unknown> | null;
  attachmentCount?: number;
  projectMembers?: { userId: string; projectRole?: string }[];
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

  const tx = {
    select: vi.fn(() => {
      let targetTable: unknown = null;
      const chain = {
        from: vi.fn((table: unknown) => {
          targetTable = table;
          return chain;
        }),
        where: vi.fn().mockReturnThis(),
        limit: vi.fn(() => {
          if (targetTable === deliverables) {
            return Promise.resolve(
              options.deliverable ? [options.deliverable] : [],
            );
          }
          if (targetTable === deliverableVersions) {
            return Promise.resolve(options.version ? [options.version] : []);
          }
          return Promise.resolve([]);
        }),
        for: vi.fn(() =>
          Promise.resolve(options.deliverable ? [options.deliverable] : []),
        ),
        then: (resolve: (val: unknown) => void) => {
          if (targetTable === deliverableAttachments) {
            resolve([{ count: options.attachmentCount ?? 0 }]);
            return;
          }
          if (targetTable === projectMembers) {
            resolve(options.projectMembers ?? []);
            return;
          }
          resolve([]);
        },
      };
      return chain;
    }),
    update: vi.fn((table: unknown) => ({
      set: vi.fn((payload: unknown) => {
        if (table === deliverables) {
          updatedDeliverables.push(payload);
        }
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
        if (
          name === 'audit_logs' ||
          (!Array.isArray(vals) &&
            typeof (vals as Record<string, unknown>)?.['action'] === 'string')
        ) {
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

describe('DeliverablesService State Machine (Complete 5x5 Matrix)', () => {
  const ALL_STATUSES: readonly DeliverableStatus[] = [
    'DRAFT',
    'INTERNAL_REVIEW',
    'CLIENT_REVIEW',
    'CHANGES_REQUESTED',
    'APPROVED',
  ];

  const VALID_TRANSITION_SET = new Set<string>([
    'DRAFT->INTERNAL_REVIEW',
    'INTERNAL_REVIEW->DRAFT',
    'INTERNAL_REVIEW->CLIENT_REVIEW',
    'CLIENT_REVIEW->APPROVED',
    'CLIENT_REVIEW->CHANGES_REQUESTED',
    'CHANGES_REQUESTED->DRAFT',
  ]);

  const baseDeliverable = {
    id: 'dlv-1',
    projectId: 'prj-1',
    milestoneId: null,
    code: 'DLV-001',
    title: 'Design System',
    description: null,
    status: 'DRAFT' as DeliverableStatus,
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

  it('throws RESOURCE_NOT_FOUND when deliverable does not exist', async () => {
    const { db } = createMockDb({ deliverable: null });
    const service = new DeliverablesService(db);

    await expect(
      service.transition(
        'dlv-missing',
        { targetStatus: 'INTERNAL_REVIEW' },
        makeActor('SUPER_ADMIN'),
      ),
    ).rejects.toMatchObject({ errorCode: 'RESOURCE_NOT_FOUND' });
  });

  describe('Invalid & Locked Transitions (19/25 matrix cells)', () => {
    for (const fromStatus of ALL_STATUSES) {
      for (const targetStatus of ALL_STATUSES) {
        const key = `${fromStatus}->${targetStatus}`;
        if (VALID_TRANSITION_SET.has(key)) {
          continue;
        }

        const expectedError =
          fromStatus === 'APPROVED'
            ? 'DELIVERABLE_LOCKED'
            : 'DELIVERABLE_INVALID_TRANSITION';

        it(`rejects ${key} with ${expectedError}`, async () => {
          const { db } = createMockDb({
            deliverable: { ...baseDeliverable, status: fromStatus },
          });
          const service = new DeliverablesService(db);

          await expect(
            service.transition(
              'dlv-1',
              { targetStatus, reason: 'Valid length reason for test' },
              makeActor('SUPER_ADMIN'),
            ),
          ).rejects.toMatchObject({ errorCode: expectedError });
        });
      }
    }
  });

  describe('Valid Transitions & Side Effects (6/25 matrix cells)', () => {
    it('allows DRAFT -> INTERNAL_REVIEW for MEMBER with releaseNotes', async () => {
      const { db, updatedDeliverables, insertedAuditLogs, insertedNotifications } =
        createMockDb({
          deliverable: { ...baseDeliverable, status: 'DRAFT' },
          version: { id: 'ver-1', releaseNotes: 'Initial handoff' },
          attachmentCount: 0,
          projectMembers: [{ userId: 'pm-1', projectRole: 'PROJECT_MANAGER' }],
        });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        { targetStatus: 'INTERNAL_REVIEW' },
        makeActor('MEMBER', 'member-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({ status: 'INTERNAL_REVIEW' });
      expect(insertedAuditLogs[0]).toMatchObject({
        action: 'DELIVERABLE_SUBMITTED_INTERNAL',
      });
      expect(insertedNotifications).toHaveLength(1);
    });

    it('allows DRAFT -> INTERNAL_REVIEW for MEMBER with attachment even without releaseNotes', async () => {
      const { db, updatedDeliverables } = createMockDb({
        deliverable: { ...baseDeliverable, status: 'DRAFT' },
        version: { id: 'ver-1', releaseNotes: null },
        attachmentCount: 1,
        projectMembers: [{ userId: 'pm-1', projectRole: 'PROJECT_MANAGER' }],
      });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        { targetStatus: 'INTERNAL_REVIEW' },
        makeActor('MEMBER', 'member-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({ status: 'INTERNAL_REVIEW' });
    });

    it('allows INTERNAL_REVIEW -> DRAFT for PROJECT_MANAGER with valid reason', async () => {
      const { db, updatedDeliverables, insertedAuditLogs, insertedNotifications } =
        createMockDb({
          deliverable: { ...baseDeliverable, status: 'INTERNAL_REVIEW' },
          version: { id: 'ver-1', releaseNotes: 'v1' },
          projectMembers: [{ userId: 'member-1', projectRole: 'MEMBER' }],
        });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        { targetStatus: 'DRAFT', reason: 'Missing mobile responsive breakpoints' },
        makeActor('PROJECT_MANAGER', 'pm-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({ status: 'DRAFT' });
      expect(insertedAuditLogs[0]).toMatchObject({
        action: 'DELIVERABLE_REJECTED_INTERNAL',
      });
      expect(insertedNotifications).toHaveLength(1);
    });

    it('allows INTERNAL_REVIEW -> CLIENT_REVIEW for PROJECT_MANAGER and sets submittedToClientAt', async () => {
      const { db, updatedDeliverables, insertedAuditLogs, insertedNotifications } =
        createMockDb({
          deliverable: { ...baseDeliverable, status: 'INTERNAL_REVIEW' },
          version: { id: 'ver-1', releaseNotes: 'v1' },
          projectMembers: [
            { userId: 'client-1', projectRole: 'CLIENT' },
            { userId: 'member-1', projectRole: 'MEMBER' },
          ],
        });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        { targetStatus: 'CLIENT_REVIEW', releaseNotes: 'Ready for client review' },
        makeActor('PROJECT_MANAGER', 'pm-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({
        status: 'CLIENT_REVIEW',
        submittedToClientAt: expect.any(Date),
      });
      expect(insertedAuditLogs[0]).toMatchObject({
        action: 'DELIVERABLE_PUBLISHED_CLIENT',
      });
      expect(insertedNotifications).toHaveLength(2);
    });

    it('allows CLIENT_REVIEW -> APPROVED for CLIENT and sets approvedAt & approvedBy', async () => {
      const { db, updatedDeliverables, insertedAuditLogs, insertedNotifications } =
        createMockDb({
          deliverable: { ...baseDeliverable, status: 'CLIENT_REVIEW' },
          version: { id: 'ver-1', releaseNotes: 'v1' },
          projectMembers: [
            { userId: 'pm-1', projectRole: 'PROJECT_MANAGER' },
            { userId: 'member-1', projectRole: 'MEMBER' },
          ],
        });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        { targetStatus: 'APPROVED' },
        makeActor('CLIENT', 'client-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({
        status: 'APPROVED',
        approvedAt: expect.any(Date),
        approvedBy: 'client-1',
      });
      expect(insertedAuditLogs[0]).toMatchObject({
        action: 'DELIVERABLE_APPROVED',
      });
      expect(insertedNotifications).toHaveLength(2);
    });

    it('allows CLIENT_REVIEW -> CHANGES_REQUESTED for CLIENT and creates system feedback comment', async () => {
      const {
        db,
        updatedDeliverables,
        insertedAuditLogs,
        insertedComments,
        insertedNotifications,
      } = createMockDb({
        deliverable: { ...baseDeliverable, status: 'CLIENT_REVIEW' },
        version: { id: 'ver-1', releaseNotes: 'v1' },
        projectMembers: [
          { userId: 'pm-1', projectRole: 'PROJECT_MANAGER' },
          { userId: 'member-1', projectRole: 'MEMBER' },
        ],
      });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

      await service.transition(
        'dlv-1',
        {
          targetStatus: 'CHANGES_REQUESTED',
          reason: 'Please adjust header contrast in dark mode',
        },
        makeActor('CLIENT', 'client-1'),
      );

      expect(updatedDeliverables[0]).toMatchObject({
        status: 'CHANGES_REQUESTED',
      });
      expect(insertedComments[0]).toMatchObject({
        isSystemFeedback: true,
        body: 'Please adjust header contrast in dark mode',
      });
      expect(insertedAuditLogs[0]).toMatchObject({
        action: 'DELIVERABLE_CHANGES_REQUESTED',
      });
      expect(insertedNotifications).toHaveLength(2);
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
          projectMembers: [{ userId: 'pm-1', projectRole: 'PROJECT_MANAGER' }],
        });
      const service = new DeliverablesService(db);
      vi.spyOn(service, 'getDeliverable').mockResolvedValue({} as never);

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

  describe('Role Matrix & Precondition Guards', () => {
    const roleCases: Array<{
      from: DeliverableStatus;
      to: DeliverableStatus;
      forbiddenRoles: UserRole[];
    }> = [
      {
        from: 'DRAFT',
        to: 'INTERNAL_REVIEW',
        forbiddenRoles: ['CLIENT'],
      },
      {
        from: 'INTERNAL_REVIEW',
        to: 'DRAFT',
        forbiddenRoles: ['MEMBER', 'CLIENT'],
      },
      {
        from: 'INTERNAL_REVIEW',
        to: 'CLIENT_REVIEW',
        forbiddenRoles: ['MEMBER', 'CLIENT'],
      },
      {
        from: 'CLIENT_REVIEW',
        to: 'APPROVED',
        forbiddenRoles: ['MEMBER', 'PROJECT_MANAGER'],
      },
      {
        from: 'CLIENT_REVIEW',
        to: 'CHANGES_REQUESTED',
        forbiddenRoles: ['MEMBER', 'PROJECT_MANAGER'],
      },
      {
        from: 'CHANGES_REQUESTED',
        to: 'DRAFT',
        forbiddenRoles: ['CLIENT'],
      },
    ];

    for (const testCase of roleCases) {
      for (const role of testCase.forbiddenRoles) {
        it(`rejects ${role} attempting ${testCase.from} -> ${testCase.to} (FORBIDDEN_ROLE)`, async () => {
          const { db } = createMockDb({
            deliverable: { ...baseDeliverable, status: testCase.from },
          });
          const service = new DeliverablesService(db);

          await expect(
            service.transition(
              'dlv-1',
              {
                targetStatus: testCase.to,
                reason: 'Valid reason >= 10 chars',
              },
              makeActor(role),
            ),
          ).rejects.toMatchObject({ errorCode: 'FORBIDDEN_ROLE' });
        });
      }
    }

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

    it('requires reason >= 10 chars when transitioning INTERNAL_REVIEW -> DRAFT', async () => {
      const { db } = createMockDb({
        deliverable: { ...baseDeliverable, status: 'INTERNAL_REVIEW' },
        version: { id: 'ver-1', releaseNotes: 'v1' },
      });
      const service = new DeliverablesService(db);

      await expect(
        service.transition(
          'dlv-1',
          { targetStatus: 'DRAFT', reason: 'short' },
          makeActor('PROJECT_MANAGER'),
        ),
      ).rejects.toMatchObject({ errorCode: 'VALIDATION_FAILED' });
    });

    it('requires reason >= 10 chars when transitioning CLIENT_REVIEW -> CHANGES_REQUESTED', async () => {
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
  });
});
