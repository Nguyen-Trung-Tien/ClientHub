import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { UserRole } from '@/lib/api/auth';

export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  avatarUrl: string | null;
  createdAt: string;
}

export const usersApi = {
  list(params?: {
    cursor?: string;
    limit?: number;
    role?: UserRole;
    search?: string;
  }): Promise<PaginatedResponse<UserListItem>> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) {
      searchParams.set('cursor', params.cursor);
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.role) {
      searchParams.set('role', params.role);
    }
    if (params?.search) {
      searchParams.set('search', params.search);
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<UserListItem>(`/users${qs ? `?${qs}` : ''}`);
  },
};
