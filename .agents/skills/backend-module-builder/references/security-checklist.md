# Backend Module Security & Drizzle Checklist

1. **IDOR Prevention:**
   - Route có `:projectId` -> dùng `@UseGuards(ProjectAccessGuard)`.
   - Route chỉ có `:deliverableId` / `:milestoneId` / `:attachmentId` -> Service hoặc Guard phải resolve `projectId` từ DB và kiểm tra `project_members` (`userId`, `projectId`, `deletedAt IS NULL`), trừ `SUPER_ADMIN`.
2. **Soft Delete:**
   - Mọi `SELECT` trên bảng có `deletedAt` đều phải có `isNull(table.deletedAt)` trong `and(...)`.
   - Bảng `audit_logs` là immutable: tuyệt đối không tạo API `UPDATE` hoặc `DELETE`.
3. **Concurrency & Locking:**
   - Khi chuyển trạng thái Deliverable, dùng `tx.select().from(deliverables).where(...).for('update')` để tránh 2 request song song chuyển trạng thái cùng lúc.
4. **Cursor Pagination:**
   - Cursor encode Base64 `{ createdAt: string, id: string }`.
   - Query `limit + 1` bản ghi để tính `hasMore` và `nextCursor` chính xác.
5. **Auth & Upload Hygiene:**
   - Không log mật khẩu, Argon2 hash, JWT, Refresh Token, Invite Token hoặc header `Cookie`/`Authorization`.
   - Kiểm tra Magic Bytes khi upload file, giới hạn 25MB, lưu bằng UUID `storageKey`.
