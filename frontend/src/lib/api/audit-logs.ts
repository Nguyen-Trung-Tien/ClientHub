import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { UserRole } from '@/lib/api/auth';

export interface AuditLogItem {
  id: string;
  projectId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
}

export const auditLogsApi = {
  list(params?: {
    cursor?: string;
    limit?: number;
    projectId?: string;
    entityType?: string;
    action?: string;
    actorId?: string;
  }): Promise<PaginatedResponse<AuditLogItem>> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) {
      searchParams.set('cursor', params.cursor);
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.projectId) {
      searchParams.set('projectId', params.projectId);
    }
    if (params?.entityType) {
      searchParams.set('entityType', params.entityType);
    }
    if (params?.action) {
      searchParams.set('action', params.action);
    }
    if (params?.actorId) {
      searchParams.set('actorId', params.actorId);
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<AuditLogItem>(
      `/audit-logs${qs ? `?${qs}` : ''}`,
    );
  },
};
