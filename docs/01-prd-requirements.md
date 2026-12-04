# 01 — Product Requirements Document (PRD): ClientHub

## 1. Tổng quan Sản phẩm & Mục tiêu
**ClientHub** là cổng thông tin khách hàng (Client Portal) chuyên dụng cho việc **quản lý bàn giao dự án (Project Deliverables)** và **quy trình phê duyệt sản phẩm (Approval Workflow)** giữa đội ngũ triển khai (Agency / Product Team) và khách hàng (Client).

### Mục tiêu cốt lõi
1. **Minh bạch hóa tiến độ:** Khách hàng theo dõi được các cột mốc (`Milestones`) và từng hạng mục bàn giao (`Deliverables`) theo thời gian thực mà không cần trao đổi rời rạc qua email/chat.
2. **Kiểm soát chặt chẽ phiên bản & phê duyệt:** Mọi sản phẩm bàn giao đều có lịch sử phiên bản (`DeliverableVersion`), luồng duyệt nội bộ trước khi trình khách hàng, và trạng thái phê duyệt bất biến (`APPROVED` khóa chỉnh sửa).
3. **Truy vết trách nhiệm (Auditability):** Mọi hành động quan trọng (nộp duyệt, phê duyệt, yêu cầu chỉnh sửa, thay đổi thành viên) đều được ghi nhận vào `audit_logs` bất biến.

---

## 2. Phạm vi Sản phẩm: MVP vs Phase 2

| Phân hệ | Phạm vi MVP (Release 1.0) | Phạm vi Phase 2 (Future) |
| :--- | :--- | :--- |
| **Xác thực & Tài khoản** | Invite-only onboarding (Admin/PM mời qua token 48h), Đăng nhập JWT + Refresh Token Rotation (`HttpOnly` Cookie), Đổi mật khẩu, Profile cá nhân | SSO (Google / Microsoft OAuth2), 2FA (TOTP), Tự động đồng bộ Slack/Teams |
| **Quản lý Dự án & Milestone** | CRUD Project, gán thành viên (`project_members`), CRUD Milestone, theo dõi tiến độ % hoàn thành tự động theo Deliverable `APPROVED` | Gantt chart tương tác, Project Templates, Budget & Time tracking |
| **Deliverables & Versioning** | State Machine 5 trạng thái, tạo phiên bản mới (`v1`, `v2`...), upload file đính kèm (Local Disk / S3 abstraction), preview ảnh/PDF, khóa Read-only khi `APPROVED` | So sánh diff trực quan giữa 2 phiên bản, Annotation trực tiếp trên ảnh/PDF |
| **Thảo luận (Comments)** | Threaded comments (2 cấp: root + replies) gắn theo `deliverable_id` và `version_id` | Mention `@user` kèm gợi ý, Rich-text Markdown editor đầy đủ |
| **Thông báo & Audit** | Real-time Notifications qua SSE (`@Sse`), Notification Center, Immutable `audit_logs` (chỉ Admin/PM xem) | Email digest hàng ngày, Webhook ra hệ thống bên ngoài |
| **UX & Đa ngôn ngữ** | Tactile Minimalism, Light & Dark Elevation Mode, Song ngữ `vi` <-> `en`, Command Palette (`Cmd/Ctrl + K`) | Custom White-label domain & branding theo từng Client |

---

## 3. Ma trận Phân quyền RBAC & Quy tắc Chống IDOR

Hệ thống có đúng **4 vai trò (Roles)** ở cấp toàn hệ thống (`users.role`):
- `SUPER_ADMIN`: Quản trị viên hệ thống, toàn quyền trên mọi dự án và người dùng.
- `PROJECT_MANAGER`: Quản lý dự án được giao, điều phối milestone/deliverable, mời `CLIENT` vào dự án của mình.
- `MEMBER`: Thành viên triển khai (Designer, Developer, QA), tạo/chỉnh sửa deliverable ở trạng thái nháp và gửi duyệt nội bộ.
- `CLIENT`: Khách hàng nghiệm thu sản phẩm, xem deliverable ở trạng thái `CLIENT_REVIEW` trở đi, bình luận, phê duyệt (`APPROVED`) hoặc yêu cầu chỉnh sửa (`CHANGES_REQUESTED`).

### 3.1. Ma trận Phân quyền Chi tiết

> **Ký hiệu:**
> - **All**: Toàn hệ thống (không giới hạn dự án).
> - **Assigned**: Chỉ trên các dự án mà user là thành viên hợp lệ trong `project_members` (`deleted_at IS NULL`).
> - **No**: Bị từ chối (`403 FORBIDDEN_ROLE` hoặc `403 FORBIDDEN_PROJECT_ACCESS`).

| Tài nguyên / Hành động | `SUPER_ADMIN` | `PROJECT_MANAGER` | `MEMBER` | `CLIENT` |
| :--- | :---: | :---: | :---: | :---: |
| **Users: Tạo / Mời tài khoản nội bộ (`PM`, `MEMBER`, `SUPER_ADMIN`)** | All | No | No | No |
| **Users: Mời tài khoản `CLIENT`** | All | Assigned (gắn ngay vào project) | No | No |
| **Users: Xem danh sách user / Khóa tài khoản** | All | Chỉ thành viên cùng project | No | No |
| **Projects: Create / Delete (Soft)** | All | No | No | No |
| **Projects: Read** | All | Assigned | Assigned | Assigned |
| **Projects: Update thông tin / Quản lý `project_members`** | All | Assigned | No | No |
| **Milestones: Create / Update / Delete** | All | Assigned | No | No |
| **Milestones: Read** | All | Assigned | Assigned | Assigned |
| **Deliverables: Create / Update (khi `DRAFT`) / Upload Version** | All | Assigned | Assigned | No |
| **Deliverables: Delete (Soft, chỉ khi chưa `APPROVED`)** | All | Assigned | No | No |
| **Deliverables: Read** | All | Assigned | Assigned | Assigned (chỉ các deliverable đã từng qua `CLIENT_REVIEW`, `APPROVED`, `CHANGES_REQUESTED`; ẩn `DRAFT` & `INTERNAL_REVIEW`) |
| **Deliverables: Submit `DRAFT` -> `INTERNAL_REVIEW`** | All | Assigned | Assigned | No |
| **Deliverables: Submit `INTERNAL_REVIEW` -> `CLIENT_REVIEW` (hoặc trả về `DRAFT`)** | All | Assigned | No | No |
| **Deliverables: `CLIENT_REVIEW` -> `APPROVED` / `CHANGES_REQUESTED`** | All (override) | No | No | Assigned |
| **Deliverables: Re-open `CHANGES_REQUESTED` -> `DRAFT` (tạo version mới)** | All | Assigned | Assigned | No |
| **Comments: Create / Read (theo phạm vi Deliverable được phép xem)** | All | Assigned | Assigned | Assigned |
| **Comments: Update / Delete** | All | Chỉ comment của chính mình | Chỉ comment của chính mình | Chỉ comment của chính mình |
| **Attachments: Upload** | All | Assigned (khi `DRAFT`/`INTERNAL_REVIEW`) | Assigned (khi `DRAFT`) | No |
| **Attachments: Download / Preview** | All | Assigned | Assigned | Assigned (theo quyền xem Deliverable) |
| **Audit Logs: Read** | All | Assigned (chỉ log của project mình quản lý) | No | No |
| **Notifications: Read / Mark Read (của chính mình)** | Own | Own | Own | Own |

### 3.2. Quy tắc Chống IDOR (Insecure Direct Object Reference)
1. **Kiểm tra thành viên dự án:** Mọi request có `:projectId` hoặc trỏ tới resource con (`milestoneId`, `deliverableId`, `attachmentId`, `commentId`) đều phải resolve ngược về `project_id` và xác minh bản ghi `(project_id, req.user.id)` tồn tại trong `project_members` với `deleted_at IS NULL`. Nếu không có -> trả về `403 FORBIDDEN_PROJECT_ACCESS` (không trả `404` để tránh dò ID, trừ khi resource thực sự không tồn tại với `SUPER_ADMIN`).
2. **Ẩn bản nháp nội bộ khỏi `CLIENT`:** `CLIENT` không được phép đọc các Deliverable đang ở trạng thái `DRAFT` hoặc `INTERNAL_REVIEW` lần đầu (khi `current_version === 1` và chưa từng gửi client). Nếu `CLIENT` cố truy cập trực tiếp qua ID -> trả về `403 FORBIDDEN_DELIVERABLE_VISIBILITY`.
3. **Cách ly Notification:** User chỉ được đọc/đánh dấu đã đọc notification có `user_id === req.user.id`.

---

## 4. Deliverable State Machine & Versioning Rules

### 4.1. Sơ đồ Chuyển đổi Trạng thái

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Create Deliverable (v1)
    DRAFT --> INTERNAL_REVIEW: PM / Member submit
    INTERNAL_REVIEW --> DRAFT: PM reject internally
    INTERNAL_REVIEW --> CLIENT_REVIEW: PM publish to Client
    CLIENT_REVIEW --> APPROVED: Client (or SuperAdmin) approve
    CLIENT_REVIEW --> CHANGES_REQUESTED: Client (or SuperAdmin) request changes
    CHANGES_REQUESTED --> DRAFT: PM / Member create new version (v+1)
    APPROVED --> [*]: Locked (Read-only forever)
```

### 4.2. Bảng Chuyển đổi Trạng thái Hợp lệ

| Từ trạng thái | Sang trạng thái | Role được phép | Điều kiện & Ràng buộc | Side Effects (trong cùng DB Transaction) |
| :--- | :--- | :--- | :--- | :--- |
| `(New)` | `DRAFT` | `SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER` | Tạo mới kèm `DeliverableVersion` đầu tiên (`version_number = 1`) | Ghi `audit_logs` (`DELIVERABLE_CREATED`) |
| `DRAFT` | `INTERNAL_REVIEW` | `SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER` | Phiên bản hiện tại phải có ít nhất 1 `attachment` hoặc `release_notes` không rỗng | Ghi `audit_logs`, gửi `notification` cho `PROJECT_MANAGER` của dự án |
| `INTERNAL_REVIEW` | `DRAFT` | `SUPER_ADMIN`, `PROJECT_MANAGER` | Bắt buộc nhập `reason` (tối thiểu 10 ký tự) | Ghi `audit_logs`, gửi `notification` cho người tạo deliverable |
| `INTERNAL_REVIEW` | `CLIENT_REVIEW` | `SUPER_ADMIN`, `PROJECT_MANAGER` | Cập nhật `submitted_to_client_at = now()` | Ghi `audit_logs`, gửi `notification` (`DELIVERABLE_SUBMITTED`) cho tất cả `CLIENT` trong dự án |
| `CLIENT_REVIEW` | `APPROVED` | `CLIENT`, `SUPER_ADMIN` | Cho phép kèm `approval_note` (tùy chọn). Đặt `approved_at = now()`, `approved_by = req.user.id` | Ghi `audit_logs`, gửi `notification` (`DELIVERABLE_APPROVED`) cho `PROJECT_MANAGER` & `MEMBER` |
| `CLIENT_REVIEW` | `CHANGES_REQUESTED` | `CLIENT`, `SUPER_ADMIN` | **Bắt buộc** nhập `reason` (tối thiểu 10 ký tự, tối đa 2000 ký tự) lưu vào `deliverable_versions.client_feedback` và tạo 1 system/feedback comment | Ghi `audit_logs`, gửi `notification` (`CHANGES_REQUESTED`) cho `PROJECT_MANAGER` & `MEMBER` |
| `CHANGES_REQUESTED` | `DRAFT` | `SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER` | Bắt buộc tạo bản ghi `DeliverableVersion` mới (`version_number = current_version + 1`), cập nhật `deliverables.current_version` | Ghi `audit_logs` (`DELIVERABLE_VERSION_CREATED`) |

### 4.3. Quy tắc Khóa & Phiên bản
- **Quy tắc Read-only khi `APPROVED`:** Một khi Deliverable chuyển sang `APPROVED`, **CẤM** mọi thao tác sửa title/description, upload thêm attachment, tạo version mới, đổi trạng thái hoặc xóa mềm. Mọi nỗ lực vi phạm trả về `409 DELIVERABLE_LOCKED`. (Vẫn cho phép đọc lịch sử và xem comment cũ; không cho phép thêm comment mới trừ khi có cấu hình mở rộng ở Phase 2 — trong MVP, `APPROVED` khóa cả tạo comment mới để bảo toàn biên bản nghiệm thu).
- **Quy tắc Tăng Version:** `current_version` chỉ tăng `+1` khi chuyển từ `CHANGES_REQUESTED` -> `DRAFT` thông qua endpoint tạo phiên bản mới (`POST /deliverables/:id/versions`). Các lần chỉnh sửa trong lúc còn ở `DRAFT` cập nhật trực tiếp trên phiên bản hiện tại.

---

## 5. Yêu cầu Phi chức năng (Non-Functional Requirements)

1. **Performance SLA:**
   - API Read (list/detail với index chuẩn): P95 `< 200ms`.
   - API Mutation (kèm transaction + audit): P95 `< 400ms`.
   - Frontend LCP (Largest Contentful Paint): `< 2.0s`; chuyển tab/route nội bộ `< 150ms` nhờ TanStack Query cache & Optimistic UI.
2. **Security:**
   - Mật khẩu hash bằng **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`).
   - Rate limiting toàn cục qua `@nestjs/throttler`: 100 req/phút cho API thường; 5 req/phút cho `/auth/login`, `/auth/accept-invite`, `/auth/refresh`.
   - HTTP Security Headers qua `@fastify/helmet` (CSP, X-Frame-Options, X-Content-Type-Options).
   - File upload giới hạn tối đa `25MB/file`, kiểm tra Magic Bytes, lưu tên file UUID.
3. **Accessibility (WCAG 2.1 Level AA):**
   - Toàn bộ interactive elements hỗ trợ keyboard navigation (`Tab`, `Enter`, `Escape`), focus ring rõ ràng (`ring-2 ring-ring`).
   - Modal/Drawer dùng Radix UI primitives có `aria-labelledby`, `aria-describedby` và focus trap.
   - Độ tương phản màu văn bản đạt tối thiểu `4.5:1`.
4. **Internationalization (i18n) & Timezone:**
   - Hỗ trợ song ngữ `vi` (Tiếng Việt) và `en` (English) qua `next-intl`, chuyển đổi tức thì không mất trạng thái trang.
   - Backend lưu trữ toàn bộ thời gian ở dạng `UTC` (`timestamptz`) và trả về chuẩn ISO-8601 (`2026-12-04T04:00:00.000Z`). Frontend format theo locale và timezone của trình duyệt người dùng.
   - Mọi thông báo lỗi từ Backend trả về `errorCode` chuẩn; Frontend map `errorCode` sang chuỗi đa ngôn ngữ trong `messages/{locale}.json`.
