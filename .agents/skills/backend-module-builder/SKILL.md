---
name: backend-module-builder
description: Scaffold and implement a NestJS 11 (Fastify) + Drizzle ORM backend module for ClientHub with mandatory RBAC, IDOR ProjectAccessGuard, DB transactions, audit logging, and cursor-based pagination.
---

# Backend Module Builder Skill

Sử dụng skill này khi tạo mới hoặc mở rộng bất kỳ module nào trong `backend/src/modules/`.

## Workflow Thực thi
1. **Đọc đặc tả trước:** Kiểm tra bảng trong `docs/03-database-design.md`, endpoint/errorCode trong `docs/04-api-contract.md`, kiến trúc trong `docs/02-system-architecture.md` và ma trận RBAC trong `docs/01-prd-requirements.md`.
2. **Scaffold khung module (nếu là module mới):**
   ```bash
   node .agents/skills/backend-module-builder/scripts/scaffold-module.mjs <module-name>
   ```
3. **Implement theo thứ tự:**
   - `dto/*.dto.ts`: Zod schema + inferred types (`z.infer<typeof ...>`).
   - `<name>.service.ts`: Inject Drizzle DB (`@Inject(DRIZZLE)`), lọc `isNull(table.deletedAt)`, bọc `db.transaction` cho mọi mutation đa bảng + ghi `audit_logs` + `notifications`.
   - `<name>.controller.ts`: Gắn `@UseGuards(JwtAuthGuard, RolesGuard, ProjectAccessGuard)`, `@Roles(...)`, tuyệt đối không viết query trong controller.
4. **Kiểm tra chéo:** Tham chiếu `references/security-checklist.md` và đối chiếu code mẫu trong `examples/deliverable-transition.service.example.ts`.

## Constraints
- **KHÔNG** dùng `any`; **KHÔNG** dùng `OFFSET` cho danh sách phân trang.
- **BẮT BUỘC** ném `AppException(errorCode, statusCode, details)` với `errorCode` đã đăng ký trong `resources/error-codes.json` và `docs/04-api-contract.md`.
- **BẮT BUỘC** ghi `audit_logs` trong cùng transaction cho các hành động tạo/sửa trạng thái/phân quyền.
