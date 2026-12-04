# AGENTS.md — ClientHub Engineering & AI Governance Map

Tài liệu này là **điểm nhập (Entry Point) bắt buộc** cho mọi AI Agent và lập trình viên làm việc trên repository **ClientHub** (Client Portal for Project Deliverables & Approval Workflow).

---

## 1. Cấu trúc Repository Tổng thể

```text
ClientHub/
├── AGENTS.md                       # Bản đồ điều hướng & quy trình bắt buộc (file này)
├── docs/                           # Source of Truth về đặc tả kỹ thuật (01 -> 06)
│   ├── 01-prd-requirements.md      # Nghiệp vụ, RBAC, chống IDOR, Deliverable State Machine, NFR
│   ├── 02-system-architecture.md   # Kiến trúc Backend/Frontend, Reverse Proxy, Auth/Cookie, Storage, SSE
│   ├── 03-database-design.md       # PostgreSQL 16+, Drizzle Schema, Indexes, Transactions, Seed
│   ├── 04-api-contract.md          # REST /api/v1, Response Envelope, Error Codes, Endpoints DTO
│   ├── 05-design-system-and-ux.md  # Tactile Minimalism, Tokens, Anti-Glitch, Motion, Components, i18n
│   └── 06-implementation-plan.md   # Lộ trình 4 Phase, Task & Definition of Done (DoD)
├── .agents/
│   ├── rules/                      # Luật cứng (bắt buộc tuân thủ trong mọi dòng code)
│   │   ├── 01-clean-code-ts.md
│   │   ├── 02-ui-ux-standards.md
│   │   └── 03-backend-security-db.md
│   └── skills/                     # Bộ kỹ năng thực thi theo quy trình chuẩn
│       ├── backend-module-builder/ # Scaffold & triển khai module Backend + RBAC/IDOR + Transaction
│       ├── frontend-ui-builder/    # Triển khai UI Feature + TanStack Query + Motion + next-intl
│       └── i18n-sync-manager/      # Đồng bộ ErrorCode / i18n (vi/en) & Cross-Check tài liệu/contract
├── backend/                        # NestJS 11 (Fastify) + Drizzle ORM + PostgreSQL 16+
└── frontend/                       # Next.js 15/16 (App Router, React 19) + Tailwind v4 + shadcn/ui
```

---

## 2. Bản đồ Đọc Tài liệu theo Tác vụ (Reading Order)

Trước khi viết bất kỳ dòng code nào, Agent **PHẢI** đọc đúng tài liệu liên quan:

| Loại tác vụ | Tài liệu `docs/` bắt buộc đọc | Rules bắt buộc | Skill nên kích hoạt |
| :--- | :--- | :--- | :--- |
| **Khởi tạo dự án / Hạ tầng** | `02-system-architecture.md`, `06-implementation-plan.md` | `01`, `03` | `backend-module-builder`, `frontend-ui-builder` |
| **Database / Migration / Seed** | `03-database-design.md`, `01-prd-requirements.md` | `03` | `backend-module-builder` |
| **Backend API / Auth / SSE / Upload** | `02-system-architecture.md`, `03-database-design.md`, `04-api-contract.md` | `01`, `03` | `backend-module-builder`, `i18n-sync-manager` |
| **Frontend Layout / Component / Page** | `05-design-system-and-ux.md`, `04-api-contract.md`, `01-prd-requirements.md` | `01`, `02` | `frontend-ui-builder` |
| **i18n / Error Mapping / Audit cuối Phase** | `04-api-contract.md`, `05-design-system-and-ux.md` | `01`, `02`, `03` | `i18n-sync-manager` |

---

## 3. Quy ước Tech Stack & Thông số Cố định (Source of Truth)

- **Database:** PostgreSQL 16+ (`postgresql://postgres:123456@localhost:5433/clienthub`).
- **Backend:** NestJS 11 (TypeScript strict, Fastify adapter, port `4000`), Drizzle ORM + `drizzle-kit`, Zod + `class-validator`, Argon2, JWT Access (15m) + Refresh Token Rotation (7d) qua `HttpOnly` Cookie (`SameSite=Lax`), `@Sse`, Helmet, `@nestjs/throttler`.
- **Frontend:** Next.js 15/16 (App Router, React 19, TypeScript strict, port `3000`), Next.js Rewrites (`/api/v1/*` -> `http://localhost:4000/api/v1/*`), Tailwind CSS v4, shadcn/ui (Radix UI), Lucide React (`strokeWidth={1.75}`), Motion (`motion/react`), TanStack Query v5, TanStack Table v8, Zustand, React Hook Form + Zod, `next-intl` (`vi` <-> `en`), Sonner, `cmdk` (`Cmd/Ctrl + K`).
- **Design Language:** Tactile Minimalism + Bento Grid. Light Mode mặc định (`#FAFAFA` / `#FFFFFF` / `#E4E4E7`), Dark Elevation (`#09090B` -> `#0F0F12` -> `#18181B` -> `#27272A`). Font: `Plus Jakarta Sans` + `JetBrains Mono`. **CẤM tuyệt đối Emoji trong UI.**

---

## 4. Quy trình Kiểm tra Trước khi Hoàn tất Task (Pre-flight Checklist)

Mỗi Agent trước khi báo hoàn thành task hoặc commit code **BẮT BUỘC** tự kiểm tra và chạy lệnh xác minh:

1. **TypeScript & Lint:**
   - `backend/`: `pnpm typecheck` (`tsc --noEmit`) và `pnpm lint` pass 0 lỗi, 0 `any`, 0 `@ts-ignore`.
   - `frontend/`: `pnpm typecheck` và `pnpm lint` pass 0 lỗi.
2. **Bảo mật & Nghiệp vụ Backend:**
   - Mọi endpoint thuộc dự án đều kiểm tra `RolesGuard` + `ProjectAccessGuard` (chống IDOR qua `project_members`).
   - Mọi thao tác chuyển trạng thái Deliverable đều tuân thủ State Machine trong `docs/01-prd-requirements.md` và chạy trong **DB Transaction** kèm `audit_logs` + `notifications`.
   - Mọi lỗi trả về đúng chuẩn `{ statusCode, errorCode, message, details, timestamp, path }` với `errorCode` đã đăng ký trong `docs/04-api-contract.md`.
3. **UI/UX & i18n Frontend:**
   - Không có text tiếng Việt/tiếng Anh hardcode trong JSX; 100% đi qua `useTranslations` / `getTranslations`.
   - Không có Emoji trong UI; mọi icon dùng Lucide React (`strokeWidth={1.75}`).
   - Đã kiểm tra Light/Dark mode, responsive, `min-w-0` + `truncate` chống tràn ngang, đủ 4 trạng thái: Loading (Skeleton), EmptyState, ErrorState, Success.
   - Đã chạy script kiểm tra đồng bộ contract & cross-check: `node .agents/skills/i18n-sync-manager/scripts/audit-contract.mjs` (khi có thay đổi `errorCode`, `messages/*.json` hoặc tài liệu đặc tả).
4. **Tests:**
   - Chạy unit/integration test liên quan đến module vừa sửa và xác nhận pass 100%.
