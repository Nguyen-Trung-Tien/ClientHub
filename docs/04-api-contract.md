# 04 — API Contract & Error Catalog: ClientHub

## 1. Quy ước RESTful & Response Envelope

- **Base Path:** `/api/v1` (Frontend gọi qua Next.js Rewrites `/api/v1/*` -> NestJS `:4000/api/v1/*`).
- **Content-Type:** `application/json` (trừ upload file dùng `multipart/form-data` và SSE dùng `text/event-stream`).

### 1.1. Success Envelope
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2026-12-04T04:00:00.000Z"
  }
}
```

### 1.2. Cursor-based Pagination Envelope
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTA0VDA0OjAwOjAwLjAwMFoiLCJpZCI6IjAxOTM...In0=",
    "hasMore": true,
    "limit": 20,
    "timestamp": "2026-12-04T04:00:00.000Z"
  }
}
```
*Query params chuẩn:* `?cursor=<base64>&limit=20` (`1 <= limit <= 100`).

### 1.3. Error Envelope (Chuẩn duy nhất cho mọi 4xx/5xx)
```json
{
  "statusCode": 409,
  "errorCode": "DELIVERABLE_LOCKED",
  "message": "Deliverable is approved and locked for modifications.",
  "details": {
    "deliverableId": "0193...",
    "currentStatus": "APPROVED"
  },
  "timestamp": "2026-12-04T04:00:00.000Z",
  "path": "/api/v1/deliverables/0193.../versions"
}
```

---

## 2. Bảng Danh mục `errorCode` Chuẩn (1-1 với `messages/{locale}.json`)

| `errorCode` | HTTP Status | Mô tả nghiệp vụ |
| :--- | :---: | :--- |
| `AUTH_INVALID_CREDENTIALS` | `401` | Email hoặc mật khẩu không chính xác |
| `AUTH_ACCOUNT_SUSPENDED` | `403` | Tài khoản đã bị khóa bởi quản trị viên |
| `AUTH_TOKEN_EXPIRED` | `401` | Access token hết hạn hoặc không hợp lệ |
| `AUTH_TOKEN_REUSED` | `401` | Phát hiện sử dụng lại Refresh Token đã thu hồi (toàn bộ phiên bị hủy) |
| `AUTH_INVITE_INVALID` | `400` | Invite token không tồn tại hoặc đã hết hạn (48h) |
| `FORBIDDEN_ROLE` | `403` | Vai trò người dùng không được phép thực hiện hành động này |
| `FORBIDDEN_PROJECT_ACCESS` | `403` | Người dùng không phải thành viên của dự án (IDOR Guard) |
| `FORBIDDEN_DELIVERABLE_VISIBILITY` | `403` | Client không được xem deliverable đang ở trạng thái nháp nội bộ |
| `VALIDATION_FAILED` | `400` | Dữ liệu đầu vào không hợp lệ (kèm `details.fields`) |
| `RESOURCE_NOT_FOUND` | `404` | Không tìm thấy tài nguyên yêu cầu |
| `RESOURCE_CONFLICT` | `409` | Trùng lặp dữ liệu duy nhất (VD: email, project code) |
| `DELIVERABLE_INVALID_TRANSITION` | `409` | Chuyển đổi trạng thái không hợp lệ theo State Machine |
| `DELIVERABLE_LOCKED` | `409` | Deliverable đã `APPROVED`, bị khóa chỉnh sửa vĩnh viễn |
| `DELIVERABLE_EMPTY_CONTENT` | `400` | Cần ít nhất 1 tệp đính kèm hoặc `releaseNotes` trước khi gửi duyệt |
| `FILE_TYPE_NOT_ALLOWED` | `400` | Magic bytes / MIME type của tệp không nằm trong danh sách cho phép |
| `FILE_TOO_LARGE` | `413` | Dung lượng tệp vượt quá giới hạn 25MB |
| `RATE_LIMIT_EXCEEDED` | `429` | Vượt quá giới hạn tần suất request |
| `INTERNAL_SERVER_ERROR` | `500` | Lỗi hệ thống không mong muốn |

---

## 3. Đặc tả Endpoints theo Module

### 3.1. Auth (`/api/v1/auth`)
| Method & Path | Role | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `POST /auth/login` | Public (5 req/m) | `{ email, password }` | `{ user: UserSummary }` + Set Cookies (`ch_access_token`, `ch_refresh_token`) |
| `POST /auth/refresh` | Public (Cookie) | *(Cookie `ch_refresh_token`)* | `{ refreshed: true }` + Rotate Cookies |
| `POST /auth/logout` | Authenticated | `{ allDevices?: boolean }` | `{ loggedOut: true }` + Clear Cookies |
| `POST /auth/accept-invite` | Public (5 req/m) | `{ token, fullName, password }` | `{ user: UserSummary }` + Set Cookies |
| `GET /auth/me` | Authenticated | — | `{ user: UserProfile }` |
| `PATCH /auth/password` | Authenticated | `{ currentPassword, newPassword }` | `{ updated: true }` |

### 3.2. Users & Invitations (`/api/v1/users`)
| Method & Path | Role | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /users` | `SUPER_ADMIN`, `PROJECT_MANAGER` | `?cursor&limit&role&search` | `UserSummary[]` (PM chỉ thấy user cùng project) |
| `POST /users/invite` | `SUPER_ADMIN`, `PROJECT_MANAGER` | `{ email, fullName, role, projectId? }` | `{ userId, inviteExpiresAt }` (PM chỉ mời được `CLIENT` kèm `projectId`) |
| `PATCH /users/:id/status` | `SUPER_ADMIN` | `{ status: 'ACTIVE' \| 'SUSPENDED' }` | `{ id, status }` |

### 3.3. Projects & Members (`/api/v1/projects`)
| Method & Path | Role & Guard | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /projects` | Authenticated | `?cursor&limit&status&search` | `ProjectSummary[]` (lọc theo `project_members` trừ `SUPER_ADMIN`) |
| `POST /projects` | `SUPER_ADMIN` | `{ code, name, description?, clientOrganization, startDate?, targetEndDate? }` | `ProjectDetail` |
| `GET /projects/:projectId` | `ProjectAccessGuard` | — | `ProjectDetail` (kèm progress %, member count) |
| `PATCH /projects/:projectId` | `SUPER_ADMIN`, `PROJECT_MANAGER` | `{ name?, description?, status?, targetEndDate? }` | `ProjectDetail` |
| `DELETE /projects/:projectId` | `SUPER_ADMIN` | — | `{ deleted: true }` (Soft delete) |
| `GET /projects/:projectId/members` | `ProjectAccessGuard` | — | `ProjectMemberDto[]` |
| `POST /projects/:projectId/members` | `SUPER_ADMIN`, `PROJECT_MANAGER` | `{ userId, projectRole }` | `ProjectMemberDto` |
| `DELETE /projects/:projectId/members/:userId` | `SUPER_ADMIN`, `PROJECT_MANAGER` | — | `{ removed: true }` |

### 3.4. Milestones (`/api/v1/projects/:projectId/milestones`)
| Method & Path | Role & Guard | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /projects/:projectId/milestones` | `ProjectAccessGuard` | — | `MilestoneDto[]` (kèm `deliverableStats`) |
| `POST /projects/:projectId/milestones` | `SUPER_ADMIN`, `PM` + Access | `{ title, description?, dueDate?, sortOrder? }` | `MilestoneDto` |
| `PATCH /milestones/:milestoneId` | `SUPER_ADMIN`, `PM` + Access | `{ title?, description?, status?, dueDate?, sortOrder? }` | `MilestoneDto` |
| `DELETE /milestones/:milestoneId` | `SUPER_ADMIN`, `PM` + Access | — | `{ deleted: true }` |

### 3.5. Deliverables & Versions (`/api/v1/deliverables`)
| Method & Path | Role & Guard | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /projects/:projectId/deliverables` | `ProjectAccessGuard` | `?cursor&limit&status&milestoneId&search` | `DeliverableSummary[]` (`CLIENT` tự động lọc bỏ `DRAFT`/`INTERNAL_REVIEW`) |
| `POST /projects/:projectId/deliverables` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | `{ title, description?, milestoneId?, assignedTo?, dueDate?, releaseNotes? }` | `DeliverableDetail` (`status: 'DRAFT'`, `currentVersion: 1`) |
| `GET /deliverables/:deliverableId` | `ProjectAccessGuard` + Visibility | — | `DeliverableDetail` (kèm `versions[]` & `attachments[]`) |
| `PATCH /deliverables/:deliverableId` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | `{ title?, description?, milestoneId?, assignedTo?, dueDate? }` | `DeliverableDetail` (chỉ khi `DRAFT`, `409` nếu `APPROVED`) |
| `POST /deliverables/:deliverableId/submit-internal` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | `{ releaseNotes? }` | `DeliverableDetail` (`DRAFT` -> `INTERNAL_REVIEW`) |
| `POST /deliverables/:deliverableId/reject-internal` | `SUPER_ADMIN`, `PM` + Access | `{ reason }` (min 10 chars) | `DeliverableDetail` (`INTERNAL_REVIEW` -> `DRAFT`) |
| `POST /deliverables/:deliverableId/publish-client` | `SUPER_ADMIN`, `PM` + Access | `{ releaseNotes? }` | `DeliverableDetail` (`INTERNAL_REVIEW` -> `CLIENT_REVIEW`) |
| `POST /deliverables/:deliverableId/approve` | `CLIENT`, `SUPER_ADMIN` + Access | `{ approvalNote? }` | `DeliverableDetail` (`CLIENT_REVIEW` -> `APPROVED`) |
| `POST /deliverables/:deliverableId/request-changes` | `CLIENT`, `SUPER_ADMIN` + Access | `{ reason }` (10..2000 chars) | `DeliverableDetail` (`CLIENT_REVIEW` -> `CHANGES_REQUESTED`) |
| `POST /deliverables/:deliverableId/versions` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | `{ releaseNotes? }` | `DeliverableDetail` (`CHANGES_REQUESTED` -> `DRAFT`, `version + 1`) |
| `DELETE /deliverables/:deliverableId` | `SUPER_ADMIN`, `PM` + Access | — | `{ deleted: true }` (`409` nếu `APPROVED`) |

### 3.6. Attachments (`/api/v1/deliverables/:deliverableId/attachments`)
| Method & Path | Role & Guard | Request | Response |
| :--- | :--- | :--- | :--- |
| `POST /deliverables/:deliverableId/attachments` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | `multipart/form-data` (`file`, max 25MB) | `AttachmentDto` (`409` nếu `APPROVED`) |
| `GET /attachments/:attachmentId/download` | `ProjectAccessGuard` + Visibility | `?disposition=inline\|attachment` | Binary Stream (`X-Content-Type-Options: nosniff`) |
| `DELETE /attachments/:attachmentId` | `SUPER_ADMIN`, `PM`, `MEMBER` + Access | — | `{ deleted: true }` (chỉ khi `DRAFT`) |

### 3.7. Comments (`/api/v1/deliverables/:deliverableId/comments`)
| Method & Path | Role & Guard | Request DTO | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /deliverables/:deliverableId/comments` | `ProjectAccessGuard` + Visibility | `?cursor&limit&versionId` | `CommentThreadDto[]` |
| `POST /deliverables/:deliverableId/comments` | `ProjectAccessGuard` + Visibility | `{ body, versionId?, parentId? }` | `CommentDto` (`409` nếu `APPROVED`) |
| `PATCH /comments/:commentId` | Author or `SUPER_ADMIN` | `{ body }` | `CommentDto` |
| `DELETE /comments/:commentId` | Author or `SUPER_ADMIN` | — | `{ deleted: true }` |

### 3.8. Notifications, Audit Logs & Dashboard
| Method & Path | Role & Guard | Request / Query | Response `data` |
| :--- | :--- | :--- | :--- |
| `GET /notifications` | Authenticated (Own) | `?cursor&limit&unreadOnly=true\|false` | `NotificationDto[]` + `unreadCount` |
| `PATCH /notifications/:id/read` | Authenticated (Own) | — | `{ id, isRead: true }` |
| `POST /notifications/read-all` | Authenticated (Own) | — | `{ updatedCount }` |
| `GET /notifications/stream` | Authenticated (`@Sse`) | — | `text/event-stream` (`notification` & `ping` events) |
| `GET /audit-logs` | `SUPER_ADMIN`, `PROJECT_MANAGER` | `?cursor&limit&projectId&entityType&action` | `AuditLogDto[]` (PM bị giới hạn trong project của mình) |
| `GET /dashboard/stats` | Authenticated | — | Role-aware Bento KPIs (`pendingApprovals`, `activeProjects`, `recentDeliverables`, `upcomingMilestones`) |
| `GET /health` | Public | — | `{ status: 'ok', db: 'up', timestamp }` |
