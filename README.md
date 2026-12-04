# ClientHub — Client Portal for Project Deliverables & Approval Workflow

Repository đặc tả kiến trúc, thiết kế hệ thống và AI Agent Governance cho **ClientHub** — cổng bàn giao dự án và phê duyệt sản phẩm dành cho Agency/Product Team và Khách hàng.

## Điểm nhập Tài liệu (Documentation Map)

- **[AGENTS.md](file:///d:/Tools/ClientHub/AGENTS.md)**: Bản đồ điều hướng bắt buộc cho AI Agent & kỹ sư.
- **[docs/01-prd-requirements.md](file:///d:/Tools/ClientHub/docs/01-prd-requirements.md)**: Nghiệp vụ, RBAC 4 vai trò (`SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER`, `CLIENT`), chống IDOR, Deliverable State Machine, NFR.
- **[docs/02-system-architecture.md](file:///d:/Tools/ClientHub/docs/02-system-architecture.md)**: Kiến trúc `backend/` (NestJS 11 Fastify) & `frontend/` (Next.js App Router), Auth Cookie + Refresh Queue, `StorageProvider`, SSE.
- **[docs/03-database-design.md](file:///d:/Tools/ClientHub/docs/03-database-design.md)**: PostgreSQL 16+ (`localhost:5433/clienthub`), 11 bảng Drizzle ORM, Composite Indexes, Transaction, Seed.
- **[docs/04-api-contract.md](file:///d:/Tools/ClientHub/docs/04-api-contract.md)**: REST `/api/v1`, Response/Error Envelope, 18 `errorCode` chuẩn i18n, toàn bộ REST & SSE endpoints.
- **[docs/05-design-system-and-ux.md](file:///d:/Tools/ClientHub/docs/05-design-system-and-ux.md)**: Tactile Minimalism + Bento Grid, Design Tokens, Anti-Glitch Layout, Motion presets, UI Components, i18n Glossary.
- **[docs/06-implementation-plan.md](file:///d:/Tools/ClientHub/docs/06-implementation-plan.md)**: Lộ trình 4 Phase & Definition of Done (DoD).

## AI Governance (`.agents/`)

- **Rules (`.agents/rules/`)**: `01-clean-code-ts.md`, `02-ui-ux-standards.md`, `03-backend-security-db.md`.
- **Skills (`.agents/skills/`)**: `backend-module-builder`, `frontend-ui-builder`, `i18n-sync-manager`.

## Kiểm tra Đồng bộ Đặc tả & Contract

```bash
node .agents/skills/i18n-sync-manager/scripts/audit-contract.mjs
```
