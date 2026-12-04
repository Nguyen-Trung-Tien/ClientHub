---
name: frontend-ui-builder
description: Build a ClientHub frontend feature in Next.js App Router with Tactile Minimalism, Anti-Glitch layout, TanStack Query v5, Motion presets, and strict next-intl (vi/en) parity.
---

# Frontend UI Builder Skill

Sử dụng skill này khi xây dựng page, drawer, modal hoặc feature component trong `frontend/src/`.

## Workflow Thực thi
1. **Đọc đặc tả:** Kiểm tra Design Tokens, Anti-Glitch Layout (`h-dvh overflow-hidden`, `min-w-0`), Z-Index và Component Catalog trong `docs/05-design-system-and-ux.md`.
2. **Tách lớp rõ ràng:**
   - API call & Zod validator -> `frontend/src/lib/api/` & `frontend/src/lib/validators/`.
   - TanStack Query / Mutation / Optimistic UI -> `frontend/src/hooks/use-*.ts`.
   - UI Presentation -> `frontend/src/components/features/<feature>/`.
3. **Tích hợp i18n & Error Mapping:**
   - Thêm key song song vào `frontend/messages/vi.json` và `frontend/messages/en.json` (tham khảo `resources/i18n-template.json`).
   - Map `errorCode` từ API sang `tErrors(err.errorCode)`.
4. **Kiểm tra UI:** Chạy `node .agents/skills/frontend-ui-builder/scripts/check-ui-hygiene.mjs` để phát hiện Emoji hoặc hardcoded UI strings trước khi hoàn tất.

## Constraints
- **CẤM** Emoji trong JSX; mọi icon dùng `lucide-react` (`strokeWidth={1.75}`).
- **BẮT BUỘC** xử lý 4 trạng thái: Loading (`Skeleton`), Empty (`EmptyState`), Error (`Retry`), Success.
- **BẮT BUỘC** `min-w-0` + `truncate` trong Flex/Grid, nút mutation phải truyền `isLoading={mutation.isPending}`.
- Tham khảo `references/anti-glitch-checklist.md` và `examples/use-deliverable-approve.hook.example.tsx`.
