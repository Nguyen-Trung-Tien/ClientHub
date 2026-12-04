import { apiClient, type PaginatedResponse } from '@/lib/api-client';
import type { EntityStatus } from '@/components/shared/status-badge';

export interface DeliverableSummary {
  id: string;
  projectId: string;
  milestoneId: string | null;
  milestoneTitle: string | null;
  code: string;
  title: string;
  description: string | null;
  status: EntityStatus;
  currentVersion: number;
  createdBy: string;
  assignedTo: string | null;
  assigneeName: string | null;
  submittedToClientAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeliverableVersionItem {
  id: string;
  deliverableId: string;
  versionNumber: number;
  releaseNotes: string | null;
  clientFeedback: string | null;
  createdBy: string;
  createdAt: string;
}

export interface DeliverableAttachmentItem {
  id: string;
  versionId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface DeliverableDetail extends DeliverableSummary {
  versions: DeliverableVersionItem[];
  attachments: DeliverableAttachmentItem[];
}

export const deliverablesApi = {
  listByProject(
    projectId: string,
    params?: {
      cursor?: string;
      limit?: number;
      status?: string;
      milestoneId?: string;
      search?: string;
    },
  ): Promise<PaginatedResponse<DeliverableSummary>> {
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
    if (params?.milestoneId) {
      searchParams.set('milestoneId', params.milestoneId);
    }
    if (params?.search) {
      searchParams.set('search', params.search);
    }
    const qs = searchParams.toString();
    return apiClient.getPaginated<DeliverableSummary>(
      `/projects/${projectId}/deliverables${qs ? `?${qs}` : ''}`,
    );
  },

  getDetail(deliverableId: string): Promise<DeliverableDetail> {
    return apiClient.get<DeliverableDetail>(`/deliverables/${deliverableId}`);
  },

  create(
    projectId: string,
    payload: {
      title: string;
      description?: string;
      milestoneId?: string;
      releaseNotes?: string;
    },
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/projects/${projectId}/deliverables`,
      payload,
    );
  },

  submitInternal(
    deliverableId: string,
    releaseNotes?: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/submit-internal`,
      { releaseNotes },
    );
  },

  rejectInternal(
    deliverableId: string,
    reason: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/reject-internal`,
      { reason },
    );
  },

  publishClient(
    deliverableId: string,
    releaseNotes?: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/publish-client`,
      { releaseNotes },
    );
  },

  approve(
    deliverableId: string,
    approvalNote?: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/approve`,
      { approvalNote },
    );
  },

  requestChanges(
    deliverableId: string,
    reason: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/request-changes`,
      { reason },
    );
  },

  createNextVersion(
    deliverableId: string,
    releaseNotes?: string,
  ): Promise<DeliverableDetail> {
    return apiClient.post<DeliverableDetail>(
      `/deliverables/${deliverableId}/versions`,
      { releaseNotes },
    );
  },

  update(
    deliverableId: string,
    payload: {
      title?: string;
      description?: string | null;
      milestoneId?: string | null;
      assignedTo?: string | null;
      dueDate?: string | null;
    },
  ): Promise<DeliverableDetail> {
    return apiClient.patch<DeliverableDetail>(
      `/deliverables/${deliverableId}`,
      payload,
    );
  },

  uploadAttachment(
    deliverableId: string,
    file: File,
  ): Promise<DeliverableAttachmentItem> {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post<DeliverableAttachmentItem>(
      `/deliverables/${deliverableId}/attachments`,
      formData,
    );
  },

  deleteAttachment(attachmentId: string): Promise<{ deleted: true }> {
    return apiClient.delete<{ deleted: true }>(`/attachments/${attachmentId}`);
  },
};
