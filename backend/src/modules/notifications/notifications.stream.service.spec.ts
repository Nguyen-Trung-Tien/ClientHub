import { firstValueFrom, take, toArray } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { NotificationsStreamService } from './notifications.stream.service';

describe('NotificationsStreamService', () => {
  it('subscribes, emits notifications to target user, and cleans up on unsubscribe', async () => {
    const service = new NotificationsStreamService();

    const receivedPromise = firstValueFrom(
      service.subscribe('user-1').pipe(take(1), toArray()),
    );

    expect(service.getActiveConnectionCount('user-1')).toBe(1);

    service.emitNotification({
      id: 'notif-1',
      userId: 'user-1',
      projectId: 'proj-1',
      type: 'DELIVERABLE_SUBMITTED',
      titleKey: 'notifications.DELIVERABLE_SUBMITTED',
      payload: { deliverableCode: 'DLV-001' },
      isRead: false,
      readAt: null,
      createdAt: new Date('2026-12-04T05:00:00.000Z'),
    });

    const events = await receivedPromise;
    expect(events).toHaveLength(1);
    expect(events[0]?.type).toBe('notification');
    expect(service.getActiveConnectionCount('user-1')).toBe(0);
  });

  it('clears all active channels on onModuleDestroy', () => {
    const service = new NotificationsStreamService();
    const sub1 = service.subscribe('user-1').subscribe();
    const sub2 = service.subscribe('user-2').subscribe();

    expect(service.getActiveConnectionCount()).toBe(2);

    service.onModuleDestroy();

    expect(service.getActiveConnectionCount()).toBe(0);
    sub1.unsubscribe();
    sub2.unsubscribe();
  });
});
