import { asc, isNull } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { deliverables, deliverableVersions } from './deliverables';
import { projects } from './projects';
import { users } from './users';

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    deliverableId: uuid('deliverable_id')
      .notNull()
      .references(() => deliverables.id),
    versionId: uuid('version_id').references(() => deliverableVersions.id),
    parentId: uuid('parent_id').references((): AnyPgColumn => comments.id),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id),
    body: text('body').notNull(),
    isSystemFeedback: boolean('is_system_feedback').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    index('idx_cmt_dlv_cursor')
      .on(
        table.deliverableId,
        table.versionId,
        asc(table.createdAt),
        asc(table.id),
      )
      .where(isNull(table.deletedAt)),
  ],
);

export type CommentRecord = typeof comments.$inferSelect;
