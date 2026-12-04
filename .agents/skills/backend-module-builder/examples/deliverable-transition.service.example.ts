// Reference pattern for atomic Deliverable state transition + Audit Log + Notification
import { HttpStatus } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

export async function approveDeliverableExample(params: {
  db: any; // Replace with DrizzleDb in real code
  deliverables: any;
  auditLogs: any;
  notifications: any;
  deliverableId: string;
  actorId: string;
  approvalNote?: string;
}) {
  const { db, deliverables, auditLogs, notifications, deliverableId, actorId, approvalNote } = params;

  return db.transaction(async (tx: any) => {
    const [current] = await tx
      .select()
      .from(deliverables)
      .where(and(eq(deliverables.id, deliverableId), isNull(deliverables.deletedAt)))
      .for('update');

    if (!current) {
      throw new Error(`RESOURCE_NOT_FOUND:${HttpStatus.NOT_FOUND}`); // Use AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND)
    }
    if (current.status === 'APPROVED') {
      throw new Error(`DELIVERABLE_LOCKED:${HttpStatus.CONFLICT}`); // Use AppException('DELIVERABLE_LOCKED', HttpStatus.CONFLICT)
    }
    if (current.status !== 'CLIENT_REVIEW') {
      throw new Error(`DELIVERABLE_INVALID_TRANSITION:${HttpStatus.CONFLICT}`);
    }

    const now = new Date();
    const [updated] = await tx
      .update(deliverables)
      .set({ status: 'APPROVED', approvedAt: now, approvedBy: actorId, updatedAt: now })
      .where(eq(deliverables.id, deliverableId))
      .returning();

    await tx.insert(auditLogs).values({
      projectId: current.projectId,
      actorId,
      action: 'DELIVERABLE_APPROVED',
      entityType: 'DELIVERABLE',
      entityId: deliverableId,
      beforeState: { status: current.status },
      afterState: { status: 'APPROVED', approvalNote: approvalNote ?? null },
    });

    await tx.insert(notifications).values({
      userId: current.createdBy,
      projectId: current.projectId,
      type: 'DELIVERABLE_APPROVED',
      titleKey: 'notifications.DELIVERABLE_APPROVED',
      payload: { deliverableId, deliverableCode: current.code },
    });

    return updated;
  });
}
