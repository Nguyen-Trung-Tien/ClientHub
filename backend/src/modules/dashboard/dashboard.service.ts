import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { AuthUser } from '../../common/decorators/current-user.decorator';
import { DRIZZLE, type DrizzleDB } from '../../database/database.module';
import {
  deliverables,
  notifications,
  projectMembers,
  projects,
} from '../../database/schema';
import type {
  DeliverableStatus,
  NotificationType,
  ProjectStatus,
} from '../../database/schema/enums';

export interface DashboardDeliverableItem {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  code: string;
  title: string;
  status: DeliverableStatus;
  currentVersion: number;
  dueDate: Date | null;
  updatedAt: Date;
}

export interface DashboardActivityItem {
  id: string;
  projectId: string | null;
  type: NotificationType;
  titleKey: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  createdAt: Date;
}

export interface DashboardStatsDto {
  kpis: {
    activeProjectsCount: number;
    pendingApprovalsCount: number;
    approvedDeliverablesCount: number;
    totalDeliverablesCount: number;
    onTimeApprovalRate: number | null;
    onTimeApprovedCount: number;
    totalApprovedWithDueDate: number;
  };
  pendingApprovals: DashboardDeliverableItem[];
  recentDeliverables: DashboardDeliverableItem[];
  recentActivity: DashboardActivityItem[];
}

export interface GlobalSearchProjectItem {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  clientOrganization: string;
}

export interface GlobalSearchDeliverableItem {
  id: string;
  projectId: string;
  projectCode: string;
  code: string;
  title: string;
  status: DeliverableStatus;
  currentVersion: number;
}

export interface GlobalSearchResultDto {
  projects: GlobalSearchProjectItem[];
  deliverables: GlobalSearchDeliverableItem[];
}

@Injectable()
export class DashboardService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDB) {}

  async getStats(actor: AuthUser): Promise<DashboardStatsDto> {
    const projectScopeIds = await this.getAccessibleProjectIds(actor);

    if (projectScopeIds !== null && projectScopeIds.length === 0) {
      const recentActivity = await this.getRecentActivity(actor.id);
      return {
        kpis: {
          activeProjectsCount: 0,
          pendingApprovalsCount: 0,
          approvedDeliverablesCount: 0,
          totalDeliverablesCount: 0,
          onTimeApprovalRate: null,
          onTimeApprovedCount: 0,
          totalApprovedWithDueDate: 0,
        },
        pendingApprovals: [],
        recentDeliverables: [],
        recentActivity,
      };
    }

    const projectConditions: SQL[] = [
      isNull(projects.deletedAt),
      eq(projects.status, 'ACTIVE'),
    ];
    if (projectScopeIds !== null) {
      projectConditions.push(inArray(projects.id, projectScopeIds));
    }

    const baseDeliverableConditions: SQL[] = [isNull(deliverables.deletedAt)];
    if (projectScopeIds !== null) {
      baseDeliverableConditions.push(
        inArray(deliverables.projectId, projectScopeIds),
      );
    }
    if (actor.role === 'CLIENT') {
      baseDeliverableConditions.push(isNotNull(deliverables.submittedToClientAt));
    }

    const pendingStatuses = this.getPendingStatusesForRole(actor.role);

    const [
      activeProjectsRow,
      deliverableStatsRow,
      pendingApprovalsRows,
      recentDeliverablesRows,
      recentActivity,
    ] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(projects)
        .where(and(...projectConditions)),
      this.db
        .select({
          totalCount: sql<number>`count(*)::int`,
          approvedCount: sql<number>`count(*) filter (where ${deliverables.status} = 'APPROVED')::int`,
          pendingCount: sql<number>`count(*) filter (where ${inArray(deliverables.status, pendingStatuses)})::int`,
          totalApprovedWithDueDate: sql<number>`count(*) filter (where ${deliverables.status} = 'APPROVED' and ${deliverables.dueDate} is not null)::int`,
          onTimeApprovedCount: sql<number>`count(*) filter (where ${deliverables.status} = 'APPROVED' and ${deliverables.dueDate} is not null and ${deliverables.approvedAt} <= ${deliverables.dueDate})::int`,
        })
        .from(deliverables)
        .where(and(...baseDeliverableConditions)),
      this.db
        .select({
          id: deliverables.id,
          projectId: deliverables.projectId,
          projectCode: projects.code,
          projectName: projects.name,
          code: deliverables.code,
          title: deliverables.title,
          status: deliverables.status,
          currentVersion: deliverables.currentVersion,
          dueDate: deliverables.dueDate,
          updatedAt: deliverables.updatedAt,
        })
        .from(deliverables)
        .innerJoin(projects, eq(deliverables.projectId, projects.id))
        .where(
          and(
            ...baseDeliverableConditions,
            isNull(projects.deletedAt),
            inArray(deliverables.status, pendingStatuses),
          ),
        )
        .orderBy(desc(deliverables.updatedAt), desc(deliverables.id))
        .limit(5),
      this.db
        .select({
          id: deliverables.id,
          projectId: deliverables.projectId,
          projectCode: projects.code,
          projectName: projects.name,
          code: deliverables.code,
          title: deliverables.title,
          status: deliverables.status,
          currentVersion: deliverables.currentVersion,
          dueDate: deliverables.dueDate,
          updatedAt: deliverables.updatedAt,
        })
        .from(deliverables)
        .innerJoin(projects, eq(deliverables.projectId, projects.id))
        .where(and(...baseDeliverableConditions, isNull(projects.deletedAt)))
        .orderBy(desc(deliverables.updatedAt), desc(deliverables.id))
        .limit(8),
      this.getRecentActivity(actor.id),
    ]);

    const stats = deliverableStatsRow[0];
    const totalApprovedWithDueDate = stats?.totalApprovedWithDueDate ?? 0;
    const onTimeApprovedCount = stats?.onTimeApprovedCount ?? 0;
    const onTimeApprovalRate =
      totalApprovedWithDueDate > 0
        ? Math.round((onTimeApprovedCount / totalApprovedWithDueDate) * 1000) /
          10
        : null;

    return {
      kpis: {
        activeProjectsCount: activeProjectsRow[0]?.count ?? 0,
        pendingApprovalsCount: stats?.pendingCount ?? 0,
        approvedDeliverablesCount: stats?.approvedCount ?? 0,
        totalDeliverablesCount: stats?.totalCount ?? 0,
        onTimeApprovalRate,
        onTimeApprovedCount,
        totalApprovedWithDueDate,
      },
      pendingApprovals: pendingApprovalsRows,
      recentDeliverables: recentDeliverablesRows,
      recentActivity,
    };
  }

  async searchGlobal(
    actor: AuthUser,
    rawQuery: string,
  ): Promise<GlobalSearchResultDto> {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      return { projects: [], deliverables: [] };
    }

    const projectScopeIds = await this.getAccessibleProjectIds(actor);
    if (projectScopeIds !== null && projectScopeIds.length === 0) {
      return { projects: [], deliverables: [] };
    }

    const pattern = `%${trimmed}%`;

    const projectConditions: SQL[] = [isNull(projects.deletedAt)];
    if (projectScopeIds !== null) {
      projectConditions.push(inArray(projects.id, projectScopeIds));
    }
    const projectSearch = or(
      ilike(projects.name, pattern),
      ilike(projects.code, pattern),
      ilike(projects.clientOrganization, pattern),
    );
    if (projectSearch) {
      projectConditions.push(projectSearch);
    }

    const deliverableConditions: SQL[] = [
      isNull(deliverables.deletedAt),
      isNull(projects.deletedAt),
    ];
    if (projectScopeIds !== null) {
      deliverableConditions.push(
        inArray(deliverables.projectId, projectScopeIds),
      );
    }
    if (actor.role === 'CLIENT') {
      deliverableConditions.push(isNotNull(deliverables.submittedToClientAt));
    }
    const deliverableSearch = or(
      ilike(deliverables.title, pattern),
      ilike(deliverables.code, pattern),
    );
    if (deliverableSearch) {
      deliverableConditions.push(deliverableSearch);
    }

    const [matchedProjects, matchedDeliverables] = await Promise.all([
      this.db
        .select({
          id: projects.id,
          code: projects.code,
          name: projects.name,
          status: projects.status,
          clientOrganization: projects.clientOrganization,
        })
        .from(projects)
        .where(and(...projectConditions))
        .orderBy(desc(projects.updatedAt))
        .limit(5),
      this.db
        .select({
          id: deliverables.id,
          projectId: deliverables.projectId,
          projectCode: projects.code,
          code: deliverables.code,
          title: deliverables.title,
          status: deliverables.status,
          currentVersion: deliverables.currentVersion,
        })
        .from(deliverables)
        .innerJoin(projects, eq(deliverables.projectId, projects.id))
        .where(and(...deliverableConditions))
        .orderBy(desc(deliverables.updatedAt))
        .limit(5),
    ]);

    return {
      projects: matchedProjects,
      deliverables: matchedDeliverables,
    };
  }

  private getPendingStatusesForRole(
    role: AuthUser['role'],
  ): DeliverableStatus[] {
    switch (role) {
      case 'CLIENT':
        return ['CLIENT_REVIEW'];
      case 'MEMBER':
        return ['DRAFT', 'CHANGES_REQUESTED'];
      case 'PROJECT_MANAGER':
      case 'SUPER_ADMIN':
        return ['INTERNAL_REVIEW', 'CLIENT_REVIEW'];
    }
  }

  private async getAccessibleProjectIds(
    actor: AuthUser,
  ): Promise<string[] | null> {
    if (actor.role === 'SUPER_ADMIN') {
      return null;
    }

    const rows = await this.db
      .select({ projectId: projectMembers.projectId })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.userId, actor.id),
          isNull(projectMembers.deletedAt),
        ),
      );

    return rows.map((r) => r.projectId);
  }

  private async getRecentActivity(
    userId: string,
  ): Promise<DashboardActivityItem[]> {
    return this.db
      .select({
        id: notifications.id,
        projectId: notifications.projectId,
        type: notifications.type,
        titleKey: notifications.titleKey,
        payload: notifications.payload,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(8);
  }
}
