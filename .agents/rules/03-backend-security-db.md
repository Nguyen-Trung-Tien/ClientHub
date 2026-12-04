# Rule 03: Backend Security, RBAC & Database Standards

Áp dụng cho **toàn bộ** mã nguồn trong `backend/`. Tham chiếu `docs/01-prd-requirements.md`, `docs/03-database-design.md`, `docs/04-api-contract.md`.

## 1. RBAC & Chống IDOR Bắt buộc
- Mọi route (trừ `/api/v1/auth/login`, `/api/v1/auth/refresh`, `/api/v1/auth/accept-invite`, `/api/v1/health`) **PHẢI** được bảo vệ bởi `JwtAuthGuard` và `RolesGuard`.
- Mọi endpoint thao tác trên tài nguyên thuộc Project (`projects/:projectId`, `milestones`, `deliverables`, `comments`, `attachments`) **BẮT BUỘC** đi qua `ProjectAccessGuard` (hoặc service check) để xác minh user tồn tại trong `project_members` với `deleted_at IS NULL` (trừ `SUPER_ADMIN`).
- Không bao giờ tin tưởng `userId` hoặc `role` gửi từ body/query; luôn lấy từ `req.user` đã giải mã từ JWT.

## 2. Database, Transaction & Soft Delete
- Mọi bảng có `deleted_at` **PHẢI** lọc `isNull(table.deletedAt)` trong tất cả câu query đọc.
- **CẤM** sửa đổi schema bằng tay trên DB; mọi thay đổi bảng/index phải đi qua Drizzle schema (`src/database/schema/*.ts`) và `drizzle-kit generate`.
- **Transaction bắt buộc (`db.transaction(async (tx) => ...)`):**
  - Chuyển trạng thái Deliverable (`submit`, `approve`, `request-changes`) -> cập nhật `deliverables` + ghi `audit_logs` + tạo `notifications` trong cùng 1 transaction.
  - Tạo `deliverable_versions` mới -> kiểm tra state + insert version + update `current_version` + ghi `audit_logs`.
  - Mời/xóa thành viên dự án -> update `project_members` + ghi `audit_logs`.
- `audit_logs` là bảng **immutable**: tuyệt đối không cung cấp API/method `UPDATE` hay `DELETE`.

## 3. Pagination, Validation & Error Contract
- Mọi API danh sách (`projects`, `deliverables`, `comments`, `notifications`, `audit-logs`) **PHẢI** dùng **Cursor-based Pagination** (`cursor`, `limit` mặc định `20`, tối đa `100`), không dùng `OFFSET` cho dữ liệu lớn.
- Mọi Request DTO phải được validate chặt chẽ bằng Zod / `class-validator` (whitelist: true, forbidNonWhitelisted: true).
- Mọi ngoại lệ nghiệp vụ phải ném `AppException(errorCode, statusCode, details?)` sử dụng đúng `errorCode` đã định nghĩa trong `docs/04-api-contract.md`.

## 4. Bảo mật Dữ liệu & File Upload
- **CẤM** log mật khẩu, Argon2 hash, JWT, Refresh Token, Invite Token hoặc header `Cookie`/`Authorization` ra console/logger.
- File upload phải: (1) kiểm tra **Magic Bytes** thực tế của file (không chỉ tin `Content-Type` hay đuôi file), (2) giới hạn dung lượng theo cấu hình, (3) lưu bằng UUID filename (không dùng `originalname` làm path để chống Path Traversal).
- Refresh Token lưu DB dưới dạng **SHA-256 hash**, áp dụng **Refresh Token Rotation** và **Reuse Detection** (thu hồi toàn bộ family nếu token cũ bị dùng lại).
