import { desc, isNull } from 'drizzle-orm';
import {
  bigint,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { deliverableStatusEnum } from './enums';
import { milestones } from './milestones';
import { projects } from './projects';
import { users } from './users';

export const deliverables = pgTable(
  'deliverables',
  {
    id: uuid('id').primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    milestoneId: uuid('milestone_id').references(() => milestones.id),
    code: varchar('code', { length: 24 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description'),
    status: deliverableStatusEnum('status').notNull().default('DRAFT'),
    currentVersion: integer('current_version').notNull().default(1),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    assignedTo: uuid('assigned_to').references(() => users.id),
    submittedToClientAt: timestamp('submitted_to_client_at', {
      withTimezone: true,
      mode: 'date',
    }),
    approvedAt: timestamp('approved_at', { withTimezone: true, mode: 'date' }),
    approvedBy: uuid('approved_by').references(() => users.id),
    dueDate: timestamp('due_date', { withTimezone: true, mode: 'date' }),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('uq_dlv_project_code_active')
      .on(table.projectId, table.code)
      .where(isNull(table.deletedAt)),
    index('idx_dlv_project_status_cursor')
      .on(table.projectId, table.status, desc(table.createdAt), desc(table.id))
      .where(isNull(table.deletedAt)),
    index('idx_dlv_milestone')
      .on(table.milestoneId, desc(table.createdAt))
      .where(isNull(table.deletedAt)),
  ],
);

export const deliverableVersions = pgTable(
  'deliverable_versions',
  {
    id: uuid('id').primaryKey(),
    deliverableId: uuid('deliverable_id')
      .notNull()
      .references(() => deliverables.id),
    versionNumber: integer('version_number').notNull(),
    releaseNotes: text('release_notes'),
    clientFeedback: text('client_feedback'),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_dlv_version').on(table.deliverableId, table.versionNumber),
  ],
);

export const deliverableAttachments = pgTable('deliverable_attachments', {
  id: uuid('id').primaryKey(),
  deliverableId: uuid('deliverable_id')
    .notNull()
    .references(() => deliverables.id),
  versionId: uuid('version_id')
    .notNull()
    .references(() => deliverableVersions.id),
  originalFilename: varchar('original_filename', { length: 255 }).notNull(),
  storageKey: varchar('storage_key', { length: 512 }).notNull().unique(),
  mimeType: varchar('mime_type', { length: 127 }).notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  uploadedBy: uuid('uploaded_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
});

export type DeliverableRecord = typeof deliverables.$inferSelect;
export type DeliverableVersionRecord = typeof deliverableVersions.$inferSelect;
export type DeliverableAttachmentRecord =
  typeof deliverableAttachments.$inferSelect;
