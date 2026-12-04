import {
  Injectable,
  type MessageEvent,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  finalize,
  interval,
  map,
  merge,
  type Observable,
  Subject,
} from 'rxjs';
import type { NotificationRecord } from '../../database/schema';

const HEARTBEAT_INTERVAL_MS = 25_000;

export interface NotificationStreamPayload {
  id: string;
  userId: string;
  projectId: string | null;
  type: NotificationRecord['type'];
  titleKey: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

@Injectable()
export class NotificationsStreamService implements OnModuleDestroy {
  private readonly channels = new Map<string, Set<Subject<MessageEvent>>>();

  subscribe(userId: string): Observable<MessageEvent> {
    const subject = new Subject<MessageEvent>();
    let userSet = this.channels.get(userId);
    if (!userSet) {
      userSet = new Set<Subject<MessageEvent>>();
      this.channels.set(userId, userSet);
    }
    userSet.add(subject);

    const heartbeat$ = interval(HEARTBEAT_INTERVAL_MS).pipe(
      map(
        (): MessageEvent => ({
          type: 'ping',
          data: { ts: new Date().toISOString() },
        }),
      ),
    );

    return merge(subject.asObservable(), heartbeat$).pipe(
      finalize(() => {
        const currentSet = this.channels.get(userId);
        if (currentSet) {
          currentSet.delete(subject);
          if (currentSet.size === 0) {
            this.channels.delete(userId);
          }
        }
        if (!subject.closed) {
          subject.complete();
        }
      }),
    );
  }

  emitToUser(userId: string, event: MessageEvent): void {
    const userSet = this.channels.get(userId);
    if (!userSet || userSet.size === 0) {
      return;
    }
    for (const subject of userSet) {
      if (!subject.closed) {
        subject.next(event);
      }
    }
  }

  emitNotification(record: NotificationStreamPayload): void {
    this.emitToUser(record.userId, {
      id: record.id,
      type: 'notification',
      data: record,
    });
  }

  emitMany(records: NotificationStreamPayload[]): void {
    for (const record of records) {
      this.emitNotification(record);
    }
  }

  getActiveConnectionCount(userId?: string): number {
    if (userId) {
      return this.channels.get(userId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.channels.values()) {
      total += set.size;
    }
    return total;
  }

  onModuleDestroy(): void {
    for (const userSet of this.channels.values()) {
      for (const subject of userSet) {
        if (!subject.closed) {
          subject.complete();
        }
      }
    }
    this.channels.clear();
  }
}
