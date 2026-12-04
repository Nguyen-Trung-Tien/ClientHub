# 06 — Implementation Plan: ClientHub (4 Phases)

Tài liệu này chia lộ trình triển khai mã nguồn thành **4 Phase** tuần tự. Mỗi Task chỉ được đánh dấu hoàn thành khi đạt đủ **Definition of Done (DoD)** và vượt qua kiểm thử đi kèm.

---

## Phase 1: Foundation, Database & Authentication
**Mục tiêu:** Dựng khung `backend/` & `frontend/`, kết nối PostgreSQL 16+ (`localhost:5433/clienthub`), hoàn chỉnh Auth Cookie + Refresh Token Rotation + Invite Onboarding.

| Task | Mô tả & File đầu ra | Definition of Done (DoD) | Kiểm thử |
| :--- | :--- | :--- | :--- |
| **1.1 Backend Bootstrap** | Khởi tạo NestJS 11 + Fastify (`backend/src/main.ts`), Helmet, Throttler, Zod env config, `AllExceptionsFilter` & `ResponseTransformInterceptor`. | Server chạy ổn định tại `:4000`, `/api/v1/health` trả `200 OK`, mọi lỗi trả đúng Error Envelope. | Unit test `AllExceptionsFilter`; curl `/api/v1/health`. |
| **1.2 Drizzle Schema & Seed** | Tạo 11 bảng trong `backend/src/database/schema/*.ts`, composite indexes, chạy `drizzle-kit generate` + `migrate`, viết `seed.ts` (4 roles + 2 projects). | Migrate sạch trên DB `clienthub`, chạy `seed.ts` 2 lần liên tiếp không lỗi (idempotent). | Verify 11 bảng & indexes trong PostgreSQL; chạy seed script. |
| **1.3 Auth & RBAC Core** | Implement `AuthModule` (Argon2id, JWT 15m, Refresh Rotation 7d + Reuse Detection), `JwtAuthGuard`, `RolesGuard`, `UsersModule` (Invite token 48h). | Login set `HttpOnly` Cookie; Refresh thu hồi token cũ; Reuse token thu hồi cả family. | Integration test: Login, Refresh Rotation, Reuse Detection, Accept Invite. |
| **1.4 Frontend Bootstrap & Proxy** | Khởi tạo Next.js App Router + React 19 + Tailwind v4 + shadcn/ui + `next-intl` (`vi`/`en`) + `next.config.ts` Rewrites (`/api/v1/*`). | App chạy tại `:3000`, `Refresh Token Queue` trong `lib/api/client.ts` hoạt động, Light/Dark & `vi`/`en` không hydration error. | Manual test chuyển locale/theme + unit test Refresh Queue khi 3 request 401 đồng thời. |
| **1.5 Auth Pages & App Shell** | Tạo trang `/login`, `/accept-invite`, và `(portal)/layout.tsx` (App Shell `h-dvh overflow-hidden`, Sidebar, TopHeader, Breadcrumb). | Đăng nhập, điều hướng và khóa route chưa đăng nhập hoạt động mượt mà. | Kiểm tra responsive mobile/desktop, 0 thanh cuộn ngang. |

---

## Phase 2: Core Domain (Projects, Milestones, Deliverables, Storage & Comments)
**Mục tiêu:** Hoàn thiện toàn bộ nghiệp vụ cốt lõi từ tạo dự án, quản lý thành viên, State Machine Deliverable đến Upload File & Threaded Comments.

| Task | Mô tả & File đầu ra | Definition of Done (DoD) | Kiểm thử |
| :--- | :--- | :--- | :--- |
| **2.1 Projects & Members** | `ProjectsModule` + `ProjectAccessGuard` (chống IDOR), CRUD Project, Add/Remove `project_members`, `audit_logs` trong transaction. | `CLIENT`/`MEMBER` chỉ thấy project được gán; truy cập project khác trả `403 FORBIDDEN_PROJECT_ACCESS`. | Integration test IDOR giữa 2 user ở 2 project khác nhau. |
| **2.2 Milestones CRUD** | `MilestonesModule` + UI tab Milestones trong Project Detail, tính tiến độ % hoàn thành dựa trên Deliverable `APPROVED`. | PM/Admin CRUD milestone; Client/Member chỉ đọc. | Unit + Integration test CRUD & tính %. |
| **2.3 Deliverables State Machine** | `DeliverablesModule` với 5 trạng thái, khóa Read-only khi `APPROVED`, bắt buộc `reason` khi `CHANGES_REQUESTED`, tạo version mới (`v+1`) trong DB Transaction. | Mọi chuyển trạng thái sai trả `409 DELIVERABLE_INVALID_TRANSITION`; sửa `APPROVED` trả `409 DELIVERABLE_LOCKED`. | Unit test toàn bộ ma trận State Machine (hợp lệ & bất hợp lệ). |
| **2.4 Storage & Attachments** | `StorageModule` (`LocalStorageProvider` + interface chuẩn S3), `AttachmentsModule` kiểm tra Magic Bytes (`file-type`), giới hạn 25MB, UUID storageKey. | Upload `.png`/`.pdf`/`.zip` thành công; upload `.svg`/`.exe` giả đuôi `.png` bị chặn `400 FILE_TYPE_NOT_ALLOWED`. | Integration test magic bytes spoofing & path traversal. |
| **2.5 Threaded Comments** | `CommentsModule` hỗ trợ `versionId` & `parentId` (2 cấp), tự tạo feedback comment khi `CHANGES_REQUESTED`, UI `CommentThread`. | Comment hiển thị theo version; không thể thêm comment khi Deliverable đã `APPROVED`. | Integration test phân quyền sửa/xóa comment của chính mình. |

---

## Phase 3: Real-time SSE, Dashboard, Command Palette & UX Polish
**Mục tiêu:** Nâng cấp trải nghiệm lên chuẩn Tactile Minimalism: thông báo real-time, Bento Dashboard, `Cmd/Ctrl + K`, Audit Logs UI và Motion polish.

| Task | Mô tả & File đầu ra | Definition of Done (DoD) | Kiểm thử |
| :--- | :--- | :--- | :--- |
| **3.1 Real-time SSE & Notification Center** | `NotificationsModule` (`@Sse('stream')` + heartbeat 25s + cleanup `OnModuleDestroy`), Frontend `useNotificationStream` + `NotificationCenter`. | Khi PM publish hoặc Client approve, tab của đối phương nhận thông báo real-time `< 1s` và cập nhật unread badge. | Test SSE reconnect khi mất mạng & memory leak cleanup. |
| **3.2 Role-aware Bento Dashboard** | `DashboardModule` (`/dashboard/stats`) + Trang chủ Bento Grid hiển thị KPIs, Pending Approvals (cho Client), Recent Deliverables. | Mỗi role thấy đúng dữ liệu phạm vi của mình; đủ Skeleton, EmptyState, ErrorState. | Test dữ liệu Dashboard cho cả 4 role. |
| **3.3 Command Palette & Audit Logs UI** | `CommandPalette` (`cmdk`, `Cmd/Ctrl + K`), trang `/audit-logs` (cho `SUPER_ADMIN` & `PM`) dùng `DataTable` TanStack Table v8 + Cursor Pagination. | Tìm kiếm nhanh dự án/deliverable, chuyển theme/ngôn ngữ qua phím tắt; Audit Logs hiển thị diff `before_state` / `after_state`. | Kiểm tra keyboard navigation & a11y focus trap. |
| **3.4 Motion & Optimistic UI** | Tinh chỉnh `motion/react` (`layoutId` tabs, spring Drawer/Modal, `MotionConfig reducedMotion="user"`), Optimistic UI cho mark-read & comment. | Animation mượt 60fps, tôn trọng `prefers-reduced-motion`, rollback chính xác khi API lỗi. | Kiểm tra thủ công với Chrome DevTools (Slow 3G & Reduced Motion). |

---

## Phase 4: Testing, Security Audit & Hardening
**Mục tiêu:** Đảm bảo chất lượng Production-ready, đồng bộ 100% Contract/i18n và vượt qua mọi bài kiểm tra bảo mật.

| Task | Mô tả & File đầu ra | Definition of Done (DoD) | Kiểm thử |
| :--- | :--- | :--- | :--- |
| **4.1 Contract, i18n & Cross-Check Audit** | Chạy `node .agents/skills/i18n-sync-manager/scripts/audit-contract.mjs` kiểm tra 100% `errorCode`, `messages/vi.json` <-> `messages/en.json`, tên bảng DB và đường dẫn tài liệu. | 0 missing key, 0 orphan errorCode, 0 hardcoded text trong JSX, 0 broken path. | Automated script exit code `0`. |
| **4.2 E2E Workflow Tests** | Viết bộ E2E test luồng chuẩn: Admin tạo Project -> PM tạo Milestone & Deliverable -> Member submit -> PM publish -> Client request changes -> Member v2 -> Client approve -> Verify locked. | Toàn bộ luồng E2E pass 100% không flaky. | `pnpm test:e2e` pass. |
| **4.3 Security & Performance Check** | Kiểm tra rate limiting, Helmet headers, không lộ stacktrace/token trong log, kiểm tra P95 API `< 200ms` với dữ liệu seed lớn. | Không có lỗ hổng IDOR, XSS, Path Traversal; `tsc --noEmit` & `lint` 0 lỗi ở cả 2 repo. | Security checklist & Typecheck/Lint pass. |
