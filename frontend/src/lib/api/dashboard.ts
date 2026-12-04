import { apiClient } from '@/lib/api-client';
import type { EntityStatus } from '@/components/shared/status-badge';
import type { NotificationType } from '@/lib/api/notifications';

export interface DashboardDeliverableItem {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  code: string;
  title: string;
  status: EntityStatus;
  currentVersion: number;
  dueDate: string | null;
  updatedAt: string;
}

export interface DashboardActivityItem {
  id: string;
  projectId: string | null;
  type: NotificationType;
  titleKey: string;
  payload: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStatsResponse {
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
  status: EntityStatus;
  clientOrganization: string;
}

export interface GlobalSearchDeliverableItem {
  id: string;
  projectId: string;
  projectCode: string;
  code: string;
  title: string;
  status: EntityStatus;
  currentVersion: number;
}

export interface GlobalSearchResponse {
  projects: GlobalSearchProjectItem[];
  deliverables: GlobalSearchDeliverableItem[];
}

export const dashboardApi = {
  getStats(): Promise<DashboardStatsResponse> {
    return apiClient.get<DashboardStatsResponse>('/dashboard/stats');
  },

  search(q: string): Promise<GlobalSearchResponse> {
    const qs = new URLSearchParams({ q }).toString();
    return apiClient.get<GlobalSearchResponse>(`/dashboard/search?${qs}`);
  },
};
