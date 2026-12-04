import { apiClient } from '@/lib/api-client';
import type { LoginFormValues } from '@/lib/validators/auth';

export type UserRole = 'SUPER_ADMIN' | 'PROJECT_MANAGER' | 'MEMBER' | 'CLIENT';
export type UserStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED';

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
}

export interface UserProfile extends UserSummary {
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export async function loginApi(
  payload: LoginFormValues,
): Promise<{ user: UserSummary }> {
  return apiClient.post<{ user: UserSummary }>('/auth/login', payload);
}

export async function logoutApi(allDevices = false): Promise<{ loggedOut: true }> {
  return apiClient.post<{ loggedOut: true }>('/auth/logout', { allDevices });
}

export async function getMeApi(signal?: AbortSignal): Promise<{ user: UserProfile }> {
  return apiClient.get<{ user: UserProfile }>('/auth/me', { signal });
}
