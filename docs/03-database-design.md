# 03 — Database Design: ClientHub (PostgreSQL 16+ & Drizzle ORM)

## 1. Kết nối & Cấu hình Connection Pool
- **Connection String (Dev):** `postgresql://postgres:123456@localhost:5433/clienthub`
- **Thư viện:** `pg` (`Pool`) + `drizzle-orm/node-postgres` + `drizzle-kit`.
- **Cấu hình Pool chuẩn:**
  - `max`: `20` (production) / `10` (dev)
  - `idleTimeoutMillis`: `30000` (30s)
  - `connectionTimeoutMillis`: `5000` (5s)
- **Quy ước chung:**
  - Khóa chính `id`: `uuid` sinh bằng `crypto.randomUUID()` (hoặc `uuidv7` ở tầng app) để không lộ thứ tự bản ghi.
  - Thời gian: 100% `timestamp(..., { withTimezone: true, mode: 'date' })` (`timestamptz`) lưu chuẩn **UTC**.
  - Soft Delete: Cột `deleted_at` (`timestamptz`, nullable). Mọi query đọc phải lọc `isNull(table.deletedAt)` (ngoại trừ `audit_logs` là bảng immutable).

---

## 2. Sơ đồ Quan hệ & Chi tiết 11 Bảng

### 2.1. `users` & `refresh_tokens`
1. **`users`**
   - `id`: `uuid` PK
   - `email`: `varchar(255)` NOT NULL UNIQUE
   - `full_name`: `varchar(120)` NOT NULL
   - `password_hash`: `text` NULLABLE (null khi user mới được mời qua Invite Token chưa kích hoạt)
   - `role`: `user_role` ENUM (`SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER`, `CLIENT`) NOT NULL
   - `status`: `user_status` ENUM (`INVITED`, `ACTIVE`, `SUSPENDED`) NOT NULL DEFAULT `'INVITED'`
   - `avatar_url`: `text` NULLABLE
   - `invite_token_hash`: `varchar(64)` NULLABLE (SHA-256)
   - `invite_expires_at`: `timestamptz` NULLABLE (48h)
   - `last_login_at`: `timestamptz` NULLABLE
   - `created_at`, `updated_at`, `deleted_at`: `timestamptz`

2. **`refresh_tokens`**
   - `id`: `uuid` PK
   - `user_id`: `uuid` FK -> `users.id` ON DELETE CASCADE NOT NULL
   - `family_id`: `uuid` NOT NULL (phục vụ Reuse Detection)
   - `token_hash`: `varchar(64)` NOT NULL UNIQUE (SHA-256)
   - `expires_at`: `timestamptz` NOT NULL
   - `revoked_at`: `timestamptz` NULLABLE
   - `user_agent`: `varchar(512)` NULLABLE
   - `ip_address`: `varchar(45)` NULLABLE
   - `created_at`: `timestamptz` NOT NULL DEFAULT now()

### 2.2. `projects` & `project_members`
3. **`projects`**
   - `id`: `uuid` PK
   - `code`: `varchar(24)` NOT NULL UNIQUE (VD: `PRJ-001`, dùng trong UI monospace & filter)
   - `name`: `varchar(180)` NOT NULL
   - `description`: `text` NULLABLE
   - `client_organization`: `varchar(180)` NOT NULL
   - `status`: `project_status` ENUM (`ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED`) NOT NULL DEFAULT `'ACTIVE'`
   - `start_date`: `timestamptz` NULLABLE
   - `target_end_date`: `timestamptz` NULLABLE
   - `created_by`: `uuid` FK -> `users.id` NOT NULL
   - `created_at`, `updated_at`, `deleted_at`: `timestamptz`

4. **`project_members`**
   - `id`: `uuid` PK
   - `project_id`: `uuid` FK -> `projects.id` NOT NULL
   - `user_id`: `uuid` FK -> `users.id` NOT NULL
   - `project_role`: `project_member_role` ENUM (`PROJECT_MANAGER`, `MEMBER`, `CLIENT`) NOT NULL
   - `added_by`: `uuid` FK -> `users.id` NOT NULL
   - `created_at`, `deleted_at`: `timestamptz`
   - **Constraint:** Partial Unique Index trên `(project_id, user_id) WHERE deleted_at IS NULL`.

### 2.3. `milestones`
5. **`milestones`**
   - `id`: `uuid` PK
   - `project_id`: `uuid` FK -> `projects.id` NOT NULL
   - `title`: `varchar(180)` NOT NULL
   - `description`: `text` NULLABLE
   - `status`: `milestone_status` ENUM (`PLANNED`, `IN_PROGRESS`, `COMPLETED`) NOT NULL DEFAULT `'PLANNED'`
   - `sort_order`: `integer` NOT NULL DEFAULT `0`
   - `due_date`: `timestamptz` NULLABLE
   - `created_at`, `updated_at`, `deleted_at`: `timestamptz`

### 2.4. `deliverables`, `deliverable_versions`, `deliverable_attachments`
6. **`deliverables`**
   - `id`: `uuid` PK
   - `project_id`: `uuid` FK -> `projects.id` NOT NULL
   - `milestone_id`: `uuid` FK -> `milestones.id` NULLABLE
   - `code`: `varchar(24)` NOT NULL (VD: `DLV-012`, unique trong phạm vi project)
   - `title`: `varchar(200)` NOT NULL
   - `description`: `text` NULLABLE
   - `status`: `deliverable_status` ENUM (`DRAFT`, `INTERNAL_REVIEW`, `CLIENT_REVIEW`, `APPROVED`, `CHANGES_REQUESTED`) NOT NULL DEFAULT `'DRAFT'`
   - `current_version`: `integer` NOT NULL DEFAULT `1`
   - `created_by`: `uuid` FK -> `users.id` NOT NULL
   - `assigned_to`: `uuid` FK -> `users.id` NULLABLE
   - `submitted_to_client_at`: `timestamptz` NULLABLE
   - `approved_at`: `timestamptz` NULLABLE
   - `approved_by`: `uuid` FK -> `users.id` NULLABLE
   - `due_date`: `timestamptz` NULLABLE
   - `created_at`, `updated_at`, `deleted_at`: `timestamptz`

7. **`deliverable_versions`**
   - `id`: `uuid` PK
   - `deliverable_id`: `uuid` FK -> `deliverables.id` NOT NULL
   - `version_number`: `integer` NOT NULL
   - `release_notes`: `text` NULLABLE
   - `client_feedback`: `text` NULLABLE (bắt buộc khi `CHANGES_REQUESTED`)
   - `created_by`: `uuid` FK -> `users.id` NOT NULL
   - `created_at`: `timestamptz` NOT NULL DEFAULT now()
   - **Constraint:** Unique `(deliverable_id, version_number)`.

8. **`deliverable_attachments`**
   - `id`: `uuid` PK
   - `deliverable_id`: `uuid` FK -> `deliverables.id` NOT NULL
   - `version_id`: `uuid` FK -> `deliverable_versions.id` NOT NULL
   - `original_filename`: `varchar(255)` NOT NULL
   - `storage_key`: `varchar(512)` NOT NULL UNIQUE
   - `mime_type`: `varchar(127)` NOT NULL
   - `size_bytes`: `bigint` NOT NULL
   - `uploaded_by`: `uuid` FK -> `users.id` NOT NULL
   - `created_at`, `deleted_at`: `timestamptz`

### 2.5. `comments` (Threaded & Version-scoped)
9. **`comments`**
   - `id`: `uuid` PK
   - `project_id`: `uuid` FK -> `projects.id` NOT NULL (denormalized để check IDOR nhanh)
   - `deliverable_id`: `uuid` FK -> `deliverables.id` NOT NULL
   - `version_id`: `uuid` FK -> `deliverable_versions.id` NULLABLE (null = comment chung; có giá trị = gắn với version cụ thể)
   - `parent_id`: `uuid` FK -> `comments.id` NULLABLE (hỗ trợ tối đa 2 cấp: root + reply)
   - `author_id`: `uuid` FK -> `users.id` NOT NULL
   - `body`: `text` NOT NULL
   - `is_system_feedback`: `boolean` NOT NULL DEFAULT `false` (true khi tự động tạo từ `CHANGES_REQUESTED`)
   - `created_at`, `updated_at`, `deleted_at`: `timestamptz`

### 2.6. `notifications` & `audit_logs`
10. **`notifications`**
    - `id`: `uuid` PK
    - `user_id`: `uuid` FK -> `users.id` NOT NULL
    - `project_id`: `uuid` FK -> `projects.id` NULLABLE
    - `type`: `notification_type` ENUM (`DELIVERABLE_SUBMITTED`, `DELIVERABLE_APPROVED`, `CHANGES_REQUESTED`, `COMMENT_ADDED`, `MEMBER_ADDED`, `PROJECT_UPDATED`) NOT NULL
    - `title_key`: `varchar(120)` NOT NULL (i18n key hoặc payload có cấu trúc)
    - `payload`: `jsonb` NOT NULL DEFAULT `'{}'` (chứa `deliverableCode`, `actorName`, `projectName`, `link`)
    - `is_read`: `boolean` NOT NULL DEFAULT `false`
    - `read_at`: `timestamptz` NULLABLE
    - `created_at`: `timestamptz` NOT NULL DEFAULT now()

11. **`audit_logs`** (Immutable — CẤM UPDATE/DELETE)
    - `id`: `uuid` PK
    - `project_id`: `uuid` FK -> `projects.id` NULLABLE
    - `actor_id`: `uuid` FK -> `users.id` NOT NULL
    - `action`: `varchar(80)` NOT NULL (VD: `DELIVERABLE_APPROVED`, `MEMBER_ADDED`)
    - `entity_type`: `varchar(50)` NOT NULL (`PROJECT`, `MILESTONE`, `DELIVERABLE`, `USER`)
    - `entity_id`: `uuid` NOT NULL
    - `before_state`: `jsonb` NULLABLE
    - `after_state`: `jsonb` NULLABLE
    - `ip_address`: `varchar(45)` NULLABLE
    - `created_at`: `timestamptz` NOT NULL DEFAULT now()

---

## 3. Chiến lược Composite Indexes (Tối ưu Filter, Sort & Cursor Pagination)

| Bảng | Tên Index | Cột (theo thứ tự) | Mục đích |
| :--- | :--- | :--- | :--- |
| `refresh_tokens` | `idx_refresh_family` | `(family_id, revoked_at)` | Thu hồi nhanh toàn bộ family khi phát hiện Reuse |
| `project_members` | `idx_pm_user_active` | `(user_id, project_id) WHERE deleted_at IS NULL` | Check IDOR & lấy danh sách dự án của user `< 5ms` |
| `deliverables` | `idx_dlv_project_status_cursor` | `(project_id, status, created_at DESC, id DESC) WHERE deleted_at IS NULL` | Filter theo trạng thái + Cursor Pagination |
| `deliverables` | `idx_dlv_milestone` | `(milestone_id, created_at DESC) WHERE deleted_at IS NULL` | Load deliverables trong 1 milestone |
| `comments` | `idx_cmt_dlv_cursor` | `(deliverable_id, version_id, created_at ASC, id ASC) WHERE deleted_at IS NULL` | Load thread comment theo version |
| `notifications` | `idx_notif_user_unread_cursor` | `(user_id, is_read, created_at DESC, id DESC)` | Đếm unread badge & phân trang Notification Center |
| `audit_logs` | `idx_audit_project_cursor` | `(project_id, created_at DESC, id DESC)` | Truy vấn nhật ký kiểm toán theo dự án |

---

## 4. Quy tắc Transaction Bắt buộc

Mọi nghiệp vụ thay đổi trạng thái hoặc liên quan đa bảng **BẮT BUỘC** bọc trong `await this.db.transaction(async (tx) => { ... })`:
1. **Chuyển trạng thái Deliverable (`submit-internal`, `publish-client`, `approve`, `request-changes`):**
   - Select `deliverables` với `FOR UPDATE` để tránh concurrent state transition race condition.
   - Validate chuyển trạng thái hợp lệ theo State Machine (`01-prd-requirements.md`).
   - Update `deliverables` (+ `deliverable_versions.client_feedback` và tạo `comments` nếu `CHANGES_REQUESTED`).
   - Insert `audit_logs` với `before_state` & `after_state`.
   - Insert `notifications` cho các thành viên liên quan; sau khi transaction commit thành công mới đẩy sự kiện qua SSE emitter.
2. **Tạo phiên bản Deliverable mới (`POST /deliverables/:id/versions`):**
   - Kiểm tra `status === 'CHANGES_REQUESTED'`.
   - Insert `deliverable_versions` (`version_number = current_version + 1`).
   - Update `deliverables` (`status = 'DRAFT'`, `current_version = current_version + 1`).
   - Insert `audit_logs`.
3. **Thêm/Xóa thành viên dự án (`project_members`):**
   - Update/Insert `project_members` + Insert `audit_logs` + Insert `notifications`.

---

## 5. Kịch bản Seed Dữ liệu Mẫu (`src/database/seed.ts`)

Script seed phải chạy idempotent (check tồn tại trước khi insert) với dữ liệu mẫu sau:
- **4 Tài khoản (Mật khẩu chung dev: `ClientHub@2026`, hash Argon2id):**
  1. `admin@clienthub.dev` — `SUPER_ADMIN` (`Nguyễn Minh Quân`)
  2. `pm@clienthub.dev` — `PROJECT_MANAGER` (`Trần Thảo Vy`)
  3. `member@clienthub.dev` — `MEMBER` (`Lê Hoàng Nam`)
  4. `client@acme.com` — `CLIENT` (`Sarah Jenkins` — Acme Corp)
- **2 Dự án mẫu:**
  1. `PRJ-001` — **Acme E-Commerce Redesign** (`ACTIVE`), gồm đủ 3 thành viên (`pm`, `member`, `client`), 3 Milestones (`Discovery`, `UI/UX Design`, `Frontend Handoff`), 4 Deliverables trải đều các trạng thái (`DRAFT`, `INTERNAL_REVIEW`, `CLIENT_REVIEW`, `APPROVED`), kèm `deliverable_versions`, `comments` mẫu và `audit_logs`.
  2. `PRJ-002` — **FinTech Mobile Portal MVP** (`ON_HOLD`), gồm `pm` và `member`, 2 Milestones, 2 Deliverables (`DRAFT`, `CHANGES_REQUESTED` có `client_feedback`).
