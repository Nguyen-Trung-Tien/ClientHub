# Rule 01: Clean Code & TypeScript Strict Standards

Áp dụng cho **toàn bộ** mã nguồn trong `backend/` và `frontend/`.

## 1. TypeScript Strictness
- Bật `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true` trong `tsconfig.json`.
- **CẤM** dùng `any`, `as any`, `@ts-ignore`, `@ts-nocheck`. Nếu cần type động chưa biết trước, dùng `unknown` và thu hẹp bằng Zod schema hoặc Type Guard.
- Mọi hàm public, service method, custom hook và exported component phải có kiểu trả về rõ ràng (explicit return type hoặc được suy luận chặt chẽ từ Zod `z.infer<typeof Schema>`).

## 2. Kiến trúc & Tách lớp (Separation of Concerns)
- **Frontend:**
  - Component (`*.tsx`) chỉ lo render UI và gắn event handler.
  - Tách logic gọi API, TanStack Query (`useQuery`/`useMutation`), Optimistic Update, và form state ra **Custom Hooks** (`hooks/use-*.ts`).
  - Tách schema validation (Zod) và API client functions ra `lib/api/` và `lib/validators/`.
- **Backend:**
  - Controller chỉ nhận DTO, gọi Service và trả Response. **CẤM** viết câu query Drizzle trực tiếp trong Controller.
  - Service chứa business logic, state machine validation, transaction và audit logging.

## 3. Naming Conventions
- **File & Folder:** `kebab-case` (VD: `deliverable-detail-drawer.tsx`, `use-deliverable-actions.ts`, `deliverables.service.ts`).
- **Component / Class / Type / Interface:** `PascalCase` (VD: `DeliverableStatusBadge`, `CreateProjectDto`).
- **Biến / Hàm / Hook:** `camelCase` (VD: `submitForReview`, `useAuthSession`).
- **Hằng số & Enum values:** `UPPER_SNAKE_CASE` (VD: `CLIENT_REVIEW`, `DELIVERABLE_LOCKED`).

## 4. Chống Double-Submit & Race Condition
- Mọi nút thực hiện mutation (`Submit`, `Approve`, `Request Changes`, `Delete`, `Save`) **BẮT BUỘC** khóa bằng `isPending` (`disabled={mutation.isPending}` + prop `isLoading={mutation.isPending}`).
- Với các hành động phá hủy hoặc không thể hoàn tác (`Approve Deliverable`, `Delete Project`, `Remove Member`), bắt buộc qua `ConfirmDialog` và giữ trạng thái loading cho đến khi mutation kết thúc.
- Mọi `useEffect` có subscription/timer/EventSource **BẮT BUỘC** trả về hàm cleanup để tránh memory leak và duplicate listener.
- Fetch request trong Client Component nên hỗ trợ `AbortSignal` từ TanStack Query (`queryFn: ({ signal }) => ...`).
