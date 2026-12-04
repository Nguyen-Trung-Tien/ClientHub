import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { EntityStatus } from '@/components/shared/status-badge';
import type { UserRole } from '@/lib/api/auth';

export type ProjectStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type MilestoneStatus = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
export type ProjectMemberRole = 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';

export interface ProjectSummary {
  id: string;
  code: string;
  name: string;
  description: string | null;
  clientOrganization: string;
  status: ProjectStatus;
  startDate: string | null;
  targetEndDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
  deliverableCount: number;
  approvedDeliverableCount: number;
  progressPercent: number;
}

export type ProjectDetail = ProjectSummary;

export interface ProjectMemberItem {
  id: string;
  projectId: string;
  userId: string;
  projectRole: ProjectMemberRole;
  addedBy: string;
  createdAt: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    avatarUrl: string | null;
  };
}

export interface MilestoneDeliverableStats {
  total: number;
  approved: number;
  inReview: number;
  draft: number;
  changesRequested: number;
  progressPercent: number;
}

export interface MilestoneItem {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  status: MilestoneStatus;
  dueDate: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  deliverableStats: MilestoneDeliverableStats;
}

export interface CreateProjectPayload {
  code: string;
  name: string;
  description?: string;
  clientOrganization: string;
  startDate?: string;
  targetEndDate?: string;
}

export interface UpdateProjectPayload {
  name?: string;
  description?: string | null;
  status?: ProjectStatus;
  targetEndDate?: string | null;
}

export interface CreateMilestonePayload {
  title: string;
  description?: string;
  dueDate?: string;
  sortOrder?: number;
}

export interface UpdateMilestonePayload {
  title?: string;
  description?: string | null;
  status?: MilestoneStatus;
  dueDate?: string | null;
  sortOrder?: number;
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

  create(payload: CreateProjectPayload): Promise<ProjectDetail> {
    return apiClient.post<ProjectDetail>('/projects', payload);
  },

  update(
    projectId: string,
    payload: UpdateProjectPayload,
  ): Promise<ProjectDetail> {
    return apiClient.patch<ProjectDetail>(`/projects/${projectId}`, payload);
  },

  remove(projectId: string): Promise<{ deleted: true }> {
    return apiClient.delete<{ deleted: true }>(`/projects/${projectId}`);
  },

  listMembers(projectId: string): Promise<ProjectMemberItem[]> {
    return apiClient.get<ProjectMemberItem[]>(`/projects/${projectId}/members`);
  },

  addMember(
    projectId: string,
    payload: { userId: string; projectRole: ProjectMemberRole },
  ): Promise<ProjectMemberItem> {
    return apiClient.post<ProjectMemberItem>(
      `/projects/${projectId}/members`,
      payload,
    );
  },

  removeMember(
    projectId: string,
    userId: string,
  ): Promise<{ removed: true }> {
    return apiClient.delete<{ removed: true }>(
      `/projects/${projectId}/members/${userId}`,
    );
  },

  listMilestones(projectId: string): Promise<MilestoneItem[]> {
    return apiClient.get<MilestoneItem[]>(`/projects/${projectId}/milestones`);
  },

  createMilestone(
    projectId: string,
    payload: CreateMilestonePayload,
  ): Promise<MilestoneItem> {
    return apiClient.post<MilestoneItem>(
      `/projects/${projectId}/milestones`,
      payload,
    );
  },

  updateMilestone(
    milestoneId: string,
    payload: UpdateMilestonePayload,
  ): Promise<MilestoneItem> {
    return apiClient.patch<MilestoneItem>(
      `/milestones/${milestoneId}`,
      payload,
    );
  },

  removeMilestone(milestoneId: string): Promise<{ deleted: true }> {
    return apiClient.delete<{ deleted: true }>(`/milestones/${milestoneId}`);
  },
};

export type { EntityStatus };
