# ClientHub — Client Portal for Project Deliverables & Approval Workflow

Cổng bàn giao dự án và phê duyệt sản phẩm dành cho Agency/Product Team và Khách hàng, xây dựng với **NestJS 11 (Fastify) + Drizzle ORM + PostgreSQL 16+** ở Backend và **Next.js 15 (App Router, React 19) + Tailwind CSS v4 + next-intl** ở Frontend.

---

## 1. Yêu cầu Hệ thống (Prerequisites)

- **Node.js:** `>= 20.x` (khuyến nghị Node.js 22 LTS)
- **Package Manager:** `pnpm` (`>= 9.x`)
- **Database:** PostgreSQL `16+` chạy tại `localhost:5433` với database tên `clienthub`

---

## 2. Cài đặt & Cấu hình Môi trường

### Bước 1: Cài đặt dependencies
Từ thư mục gốc (`clienthub/`):

```bash
pnpm install
pnpm run install:all
```

### Bước 2: Tạo file `.env` từ template
- **Backend:**
  ```bash
  cp backend/.env.example backend/.env
  ```
  Cập nhật `JWT_ACCESS_SECRET` (tối thiểu 32 ký tự ngẫu nhiên) và kiểm tra `DATABASE_URL` (`postgresql://postgres:123456@localhost:5433/clienthub`), `PORT=4000`, `FRONTEND_URL=http://localhost:3000`.

- **Frontend:**
  ```bash
  cp frontend/.env.example frontend/.env.local
  ```
  Kiểm tra `PORT=3000` và `BACKEND_INTERNAL_URL=http://127.0.0.1:4000` (dùng cho Next.js Rewrites `/api/v1/*`).

---

## 3. Khởi tạo Database (Migration & Seed)

Chạy Drizzle migration và seed dữ liệu mẫu (idempotent):

```bash
pnpm --dir backend db:migrate
pnpm --dir backend db:seed
```

---

## 4. Khởi chạy Ứng dụng

### Chế độ Development (1 lệnh duy nhất)
Chạy song song cả **Backend (`:4000`)** và **Frontend (`:3000`)** từ thư mục gốc bằng `concurrently` (tự tắt cả hai khi bấm `Ctrl + C` hoặc khi một bên crash):

```bash
pnpm dev
```

Hoặc chạy riêng từng dịch vụ:

```bash
pnpm run dev:be   # Backend API: http://localhost:4000/api/v1 (Swagger: /api/docs)
pnpm run dev:fe   # Frontend UI: http://localhost:3000
```

### Chế độ Production

```bash
pnpm run build:all
pnpm --dir backend start:prod
pnpm --dir frontend start
```

---

## 5. Danh sách Tài khoản Demo (Seed Data)

Mật khẩu chung cho tất cả tài khoản demo: `ClientHub@2026`

| Vai trò (`Role`) | Email | Mô tả phạm vi quyền |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | `admin@clienthub.dev` | Toàn quyền hệ thống, quản lý users, projects, audit logs |
| `PROJECT_MANAGER` | `pm@clienthub.dev` | Quản lý dự án được gán, milestones, publish deliverable cho client |
| `MEMBER` | `member@clienthub.dev` | Tạo/cập nhật deliverable (`DRAFT`), upload đính kèm, submit internal review |
| `CLIENT` | `client@acme.com` | Xem dự án được gán, phê duyệt (`APPROVED`) hoặc yêu cầu chỉnh sửa (`CHANGES_REQUESTED`) |

---

## 6. Kiểm thử & Kiểm tra Đồng bộ (Tests & Audit)

```bash
# Chạy toàn bộ Unit Test & RBAC/IDOR Integration Test (Backend)
pnpm --dir backend test

# Kiểm tra TypeScript & Lint
pnpm --dir backend typecheck && pnpm --dir backend lint
pnpm --dir frontend typecheck && pnpm --dir frontend lint

# Kiểm tra đồng bộ Contract, ErrorCode & i18n (vi/en)
node .agents/skills/i18n-sync-manager/scripts/audit-contract.mjs

# Kiểm tra UI Hygiene (0 emoji)
node .agents/skills/frontend-ui-builder/scripts/check-ui-hygiene.mjs
```

---

## 7. Tài liệu Kiến trúc & AI Governance

- **[AGENTS.md](file:///d:/Tools/ClientHub/AGENTS.md)**: Bản đồ điều hướng bắt buộc cho AI Agent & kỹ sư.
- **[docs/01-prd-requirements.md](file:///d:/Tools/ClientHub/docs/01-prd-requirements.md)**: Nghiệp vụ, RBAC 4 vai trò, chống IDOR, Deliverable State Machine, NFR.
- **[docs/02-system-architecture.md](file:///d:/Tools/ClientHub/docs/02-system-architecture.md)**: Kiến trúc `backend/` & `frontend/`, Auth Cookie + Refresh Queue, `StorageProvider`, SSE.
- **[docs/03-database-design.md](file:///d:/Tools/ClientHub/docs/03-database-design.md)**: PostgreSQL 16+, 11 bảng Drizzle ORM, Composite Indexes, Transaction, Seed.
- **[docs/04-api-contract.md](file:///d:/Tools/ClientHub/docs/04-api-contract.md)**: REST `/api/v1`, Response/Error Envelope, 18 `errorCode` chuẩn i18n.
- **[docs/05-design-system-and-ux.md](file:///d:/Tools/ClientHub/docs/05-design-system-and-ux.md)**: Tactile Minimalism + Bento Grid, Design Tokens, Anti-Glitch Layout, Motion presets, i18n Glossary.
- **[docs/06-implementation-plan.md](file:///d:/Tools/ClientHub/docs/06-implementation-plan.md)**: Lộ trình 4 Phase & Definition of Done (DoD).
