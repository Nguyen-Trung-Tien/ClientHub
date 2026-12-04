import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { EntityStatus } from '@/components/shared/status-badge';

export interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  description: string | null;
  clientOrganization: string;
  status: EntityStatus;
  startDate: string | null;
  targetEndDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectSummary {
  memberCount: number;
  deliverableStats: {
    total: number;
    approved: number;
    progressPercent: number;
  };
}

export interface MilestoneItem {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: EntityStatus;
  dueDate: string | null;
  sortOrder: number;
  deliverableStats: {
    total: number;
    approved: number;
    progressPercent: number;
  };
}

export const projectsApi = {
  list(params?: {
    cursor?: string;
    limit?: number;
    status?: string;
    search?: string;
  }): Promise<PaginatedResponse<ProjectSummary>> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) {
      searchParams.set('cursor', params.cursor);
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.status) {
      searchParams.set('status', params.status);
    }
    if (params?.search) {
      searchParams.set('search', params.search);
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<ProjectSummary>(
      `/projects${qs ? `?${qs}` : ''}`,
    );
  },

  getDetail(projectId: string): Promise<ProjectDetail> {
    return apiClient.get<ProjectDetail>(`/projects/${projectId}`);
  },

  listMilestones(projectId: string): Promise<MilestoneItem[]> {
    return apiClient.get<MilestoneItem[]>(`/projects/${projectId}/milestones`);
  },
};
