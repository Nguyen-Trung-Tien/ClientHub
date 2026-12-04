import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { UserRole } from '@/lib/api/auth';

export interface CommentDto {
  id: string;
  projectId: string;
  deliverableId: string;
  versionId: string | null;
  versionNumber: number | null;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  isSystemFeedback: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentThreadDto extends CommentDto {
  replies: CommentDto[];
}

export const commentsApi = {
  list(
    deliverableId: string,
    params?: {
      cursor?: string;
      limit?: number;
      versionId?: string;
      versionNumber?: number;
    },
  ): Promise<PaginatedResponse<CommentThreadDto>> {
    const searchParams = new URLSearchParams();
    if (params?.cursor) {
      searchParams.set('cursor', params.cursor);
    }
    if (params?.limit) {
      searchParams.set('limit', String(params.limit));
    }
    if (params?.versionId) {
      searchParams.set('versionId', params.versionId);
    }
    if (params?.versionNumber !== undefined) {
      searchParams.set('versionNumber', String(params.versionNumber));
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<CommentThreadDto>(
      `/deliverables/${deliverableId}/comments${qs ? `?${qs}` : ''}`,
    );
  },

  create(
    deliverableId: string,
    body: {
      body: string;
      versionId?: string;
      versionNumber?: number;
      parentId?: string;
    },
  ): Promise<CommentDto> {
    return apiClient.post<CommentDto>(
      `/deliverables/${deliverableId}/comments`,
      body,
    );
  },

  update(commentId: string, body: string): Promise<CommentDto> {
    return apiClient.patch<CommentDto>(`/comments/${commentId}`, { body });
  },

  remove(commentId: string): Promise<{ deleted: true }> {
    return apiClient.delete<{ deleted: true }>(`/comments/${commentId}`);
  },
};
