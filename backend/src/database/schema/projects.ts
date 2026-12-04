import { isNull } from 'drizzle-orm';
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { projectMemberRoleEnum, projectStatusEnum } from './enums';
import { users } from './users';

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey(),
  code: varchar('code', { length: 24 }).notNull().unique(),
  name: varchar('name', { length: 180 }).notNull(),
  description: text('description'),
  clientOrganization: varchar('client_organization', { length: 180 }).notNull(),
  status: projectStatusEnum('status').notNull().default('ACTIVE'),
  startDate: timestamp('start_date', { withTimezone: true, mode: 'date' }),
  targetEndDate: timestamp('target_end_date', {
    withTimezone: true,
    mode: 'date',
  }),
  createdBy: uuid('created_by')
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
});

export const projectMembers = pgTable(
  'project_members',
  {
    id: uuid('id').primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    projectRole: projectMemberRoleEnum('project_role').notNull(),
    addedBy: uuid('added_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    uniqueIndex('uq_pm_project_user_active')
      .on(table.projectId, table.userId)
      .where(isNull(table.deletedAt)),
    index('idx_pm_user_active')
      .on(table.userId, table.projectId)
      .where(isNull(table.deletedAt)),
  ],
);

export type ProjectRecord = typeof projects.$inferSelect;
export type ProjectMemberRecord = typeof projectMembers.$inferSelect;
