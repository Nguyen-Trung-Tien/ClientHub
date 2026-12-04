import { pgEnum } from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', [
  'SUPER_ADMIN',
  'PROJECT_MANAGER',
  'MEMBER',
  'CLIENT',
]);

export const userStatusEnum = pgEnum('user_status', [
  'INVITED',
  'ACTIVE',
  'SUSPENDED',
]);

export const projectStatusEnum = pgEnum('project_status', [
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'ARCHIVED',
]);

export const projectMemberRoleEnum = pgEnum('project_member_role', [
  'PROJECT_MANAGER',
  'MEMBER',
  'CLIENT',
]);

export const milestoneStatusEnum = pgEnum('milestone_status', [
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
]);

export const deliverableStatusEnum = pgEnum('deliverable_status', [
  'DRAFT',
  'INTERNAL_REVIEW',
  'CLIENT_REVIEW',
  'APPROVED',
  'CHANGES_REQUESTED',
]);

export const notificationTypeEnum = pgEnum('notification_type', [
  'DELIVERABLE_SUBMITTED',
  'DELIVERABLE_APPROVED',
  'CHANGES_REQUESTED',
  'COMMENT_ADDED',
  'MEMBER_ADDED',
  'PROJECT_UPDATED',
]);

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type UserStatus = (typeof userStatusEnum.enumValues)[number];
export type ProjectStatus = (typeof projectStatusEnum.enumValues)[number];
export type ProjectMemberRole =
  (typeof projectMemberRoleEnum.enumValues)[number];
export type MilestoneStatus = (typeof milestoneStatusEnum.enumValues)[number];
export type DeliverableStatus =
  (typeof deliverableStatusEnum.enumValues)[number];
export type NotificationType =
  (typeof notificationTypeEnum.enumValues)[number];
