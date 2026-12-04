# 05 — Design System & UX Architecture: ClientHub

Phong cách thiết kế: **Tactile Minimalism + Bento Grid** (cảm hứng Linear / Stripe).
**Quy tắc bất biến:** CẤM tuyệt đối Emoji trong toàn bộ giao diện; mọi icon dùng **Lucide React** với `strokeWidth={1.75}`.

---

## 1. Design Tokens (Light Default & Dark Elevation Mode)

### 1.1. Color Tokens (CSS Variables trong `globals.css`)

| Token | Light Mode (Default) | Dark Elevation Mode (`.dark`) | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FAFAFA` | `#09090B` | Nền App Shell tổng thể |
| `--bg-surface` | `#FFFFFF` | `#0F0F12` | Nền Card, Bento Tile, Table, Sidebar |
| `--bg-elevated` | `#FFFFFF` | `#18181B` | Nền Modal, Drawer, Popover, Dropdown |
| `--bg-subtle` | `#F4F4F5` | `#27272A` | Nền hover row, input disabled, pill |
| `--border-default` | `#E4E4E7` | `#27272A` | Viền 1px mảnh cho Card, Input, Divider |
| `--border-strong` | `#D4D4D8` | `#3F3F46` | Viền hover, focus border |
| `--text-primary` | `#09090B` | `#FAFAFA` | Tiêu đề, nội dung chính |
| `--text-secondary` | `#52525B` | `#A1A1AA` | Mô tả phụ, metadata, timestamp |
| `--text-muted` | `#71717A` | `#71717A` | Placeholder, label phụ |
| `--accent-primary` | `#18181B` | `#FAFAFA` | Primary CTA button (High-contrast) |
| `--accent-brand` | `#2563EB` | `#3B82F6` | Active tab indicator, focus ring, links |

### 1.2. Semantic Status Tokens (Deliverable & Project)
- `DRAFT`: Neutral (`bg-zinc-100 text-zinc-700 border-zinc-200` / dark: `bg-zinc-800/80 text-zinc-300 border-zinc-700`)
- `INTERNAL_REVIEW`: Indigo (`bg-indigo-50 text-indigo-700 border-indigo-200` / dark: `bg-indigo-950/60 text-indigo-300 border-indigo-800`)
- `CLIENT_REVIEW`: Amber (`bg-amber-50 text-amber-700 border-amber-200` / dark: `bg-amber-950/60 text-amber-300 border-amber-800`)
- `APPROVED`: Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200` / dark: `bg-emerald-950/60 text-emerald-300 border-emerald-800`)
- `CHANGES_REQUESTED`: Rose (`bg-rose-50 text-rose-700 border-rose-200` / dark: `bg-rose-950/60 text-rose-300 border-rose-800`)

### 1.3. Typography, Spacing, Radius & Z-Index Scale
- **Fonts:** `Plus Jakarta Sans` (`--font-sans`) cho UI/Headings; `JetBrains Mono` (`--font-mono`) cho Project Code (`PRJ-001`), Deliverable Code (`DLV-012`), Version (`v1.0`), Timestamp/Metrics (`tabular-nums`).
- **Type Scale:** `xs (12px)`, `sm (13px/14px)`, `base (14px/15px)`, `lg (16px)`, `xl (20px)`, `2xl (24px, tracking-tight font-semibold)`.
- **Radius:** Card/Bento `12px` (`rounded-xl`), Button/Input `8px` (`rounded-lg`), Badge/Pill `6px` (`rounded-md`).
- **Z-Index Scale Chuẩn (Chống đè UI):**
  - `z-10`: Sticky table header
  - `z-20`: Sticky App Header / Sidebar
  - `z-30`: Backdrop overlay
  - `z-40`: Slide-over Drawer (`DeliverableDetailDrawer`)
  - `z-50`: Modal / `ConfirmDialog`
  - `z-60`: Popover / DropdownMenu / Select / DatePicker
  - `z-70`: `CommandPalette` (`Cmd/Ctrl + K`)
  - `z-80`: Sonner Toast

---

## 2. Quy tắc Anti-Glitch Layout & Hydration

1. **App Shell Khóa Cuộn Ngoài:**
   ```tsx
   <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-canvas)]">
     <Sidebar className="hidden md:flex w-60 shrink-0" />
     <div className="flex flex-1 flex-col min-w-0">
       <TopHeader className="h-14 shrink-0" />
       <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 md:p-6">
         {children}
       </main>
     </div>
   </div>
   ```
2. **Luật `min-w-0` & `truncate`:** Mọi Flex/Grid item chứa tên file, email, tiêu đề deliverable **PHẢI** có `min-w-0` trên container cha và `truncate` (hoặc `line-clamp-2`) trên text node.
3. **Bảng dữ liệu cuộn nội bộ:** `DataTable` luôn bọc trong `<div className="w-full overflow-x-auto rounded-xl border">`.
4. **Chống Hydration Mismatch:**
   - Theme dùng `next-themes` (`attribute="class"`, `defaultTheme="light"`, `enableSystem={false}` hoặc suppressHydrationWarning trên `<html>`). Các nút toggle theme chỉ render icon phụ thuộc `resolvedTheme` sau khi `mounted === true`.
   - Locale dùng `next-intl` đọc từ URL `[locale]` (`vi` / `en`) ở Server Component để HTML SSR khớp 100% với Client.

---

## 3. Hệ thống Animation (`motion/react`)

- **Root Wrapper:** `<MotionConfig reducedMotion="user">` bọc ở `[locale]/layout.tsx`.
- **Presets Thời lượng:**
  - Micro-interaction (Button press, Badge transition): `150ms`, `ease: [0.22, 1, 0.36, 1]`.
  - Panel / Tab (`layoutId="active-tab-pill"`): `200ms` spring (`stiffness: 380, damping: 32`).
  - Modal / Drawer: `220ms`–`250ms` (`opacity` + `translateY(8px)` hoặc `translateX(100%)`).
- **Stagger Limit:** Danh sách Bento/Deliverable chỉ stagger tối đa `6` item đầu (`delay: Math.min(index, 6) * 0.03`), không stagger bảng lớn.
- **Optimistic UI + Rollback:** Với các hành động nhanh như Mark Notification Read hoặc Edit Comment, cập nhật TanStack Query cache ngay lập tức trong `onMutate`, lưu `previousData`, và rollback trong `onError` kèm Sonner toast lỗi.

---

## 4. Danh mục Component Tái sử dụng (`components/ui/` & `components/shared/`)

| Component | Thư mục | Specs & Hành vi Bắt buộc |
| :--- | :--- | :--- |
| `Button` | `ui/button.tsx` | Variants: `primary`, `secondary`, `outline`, `ghost`, `destructive`. **Bắt buộc** có prop `isLoading?: boolean` (tự động `disabled`, hiển thị `Loader2` `animate-spin` `strokeWidth={1.75}`). |
| `Card` | `ui/card.tsx` | Bento surface (`bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl`), padding chuẩn `p-5`. |
| `Input`, `Textarea`, `Select`, `DatePicker` | `ui/` | Tương thích React Hook Form, hiển thị error message i18n bên dưới (`role="alert"`), `min-h-9` (36px). |
| `Modal` & `Drawer` | `ui/dialog.tsx`, `ui/sheet.tsx` | Radix Dialog/Sheet, khóa scroll nền, hỗ trợ `Escape`, Z-index đúng scale (`z-50` / `z-40`). |
| `ConfirmDialog` | `shared/confirm-dialog.tsx` | Dùng cho Approve Deliverable, Request Changes, Delete Project/Member. Nhận `title`, `description`, `variant`, `isLoading`, `onConfirm`. |
| `Popover` & `DropdownMenu` | `ui/` | Radix primitives (`z-60`), keyboard navigable, không bị cắt bởi container `overflow-hidden` (dùng Portal). |
| `Alert` | `ui/alert.tsx` | Inline banner cho trạng thái `APPROVED` (locked notice) hoặc `CHANGES_REQUESTED` (hiển thị lý do từ Client). |
| `Toast` (Sonner) | `ui/sonner.tsx` | Đặt ở root layout (`z-80`), dùng cho kết quả mutation & SSE real-time alert. Không dùng Emoji. |
| `NotificationCenter` | `shared/notification-center.tsx` | Bell icon + unread count badge (`JetBrains Mono`), Popover danh sách cursor-paginated, nút "Mark all read", kết nối SSE live. |
| `DataTable` | `shared/data-table.tsx` | Powered by **TanStack Table v8**, tích hợp sẵn `Skeleton` rows khi loading, `EmptyState` khi rỗng, sorting & cursor "Load more". |
| `StatusBadge` | `shared/status-badge.tsx` | Map trực tiếp `DeliverableStatus` / `ProjectStatus` / `MilestoneStatus` sang Semantic Token + Lucide icon (`14px`) + nhãn i18n. |
| `CommandPalette` | `shared/command-palette.tsx` | `cmdk` kích hoạt bằng `Cmd/Ctrl + K` (`z-70`): tìm nhanh Project, Deliverable, chuyển trang, đổi Theme/Ngôn ngữ. |
| `Navigation` & `Breadcrumb` | `shared/app-shell/` | Sidebar thu gọn được trên mobile (Sheet), Breadcrumb động theo `Project > Milestone > Deliverable`. |

---

## 5. Quy tắc i18n (`vi` <-> `en`) & Bảng Thuật ngữ (Glossary)

### 5.1. Cấu trúc Namespace (`messages/vi.json` & `messages/en.json`)
- `common`: actions (`save`, `cancel`, `delete`, `confirm`, `retry`, `loading`, `search`), pagination (`loadMore`), theme, language.
- `nav`: `dashboard`, `projects`, `auditLogs`, `users`, `settings`, `commandPalettePlaceholder`.
- `auth`: `loginTitle`, `email`, `password`, `signIn`, `acceptInviteTitle`, `logout`.
- `roles`: `SUPER_ADMIN`, `PROJECT_MANAGER`, `MEMBER`, `CLIENT`.
- `status`: `DRAFT`, `INTERNAL_REVIEW`, `CLIENT_REVIEW`, `APPROVED`, `CHANGES_REQUESTED`, `ACTIVE`, `ON_HOLD`, `COMPLETED`, `ARCHIVED`.
- `deliverables`: `createTitle`, `submitInternal`, `publishClient`, `approve`, `requestChanges`, `newVersion`, `lockedBanner`, `reasonPlaceholder`.
- `notifications`: map theo `notification_type` (`DELIVERABLE_SUBMITTED`, `DELIVERABLE_APPROVED`, ...).
- `errors`: **Map 1-1 toàn bộ 18 `errorCode`** từ `docs/04-api-contract.md`.

### 5.2. Bảng Thuật ngữ Thống nhất (Glossary)
| Thuật ngữ gốc | Tiếng Việt (`vi`) | Tiếng Anh (`en`) |
| :--- | :--- | :--- |
| Project | Dự án | Project |
| Milestone | Cột mốc | Milestone |
| Deliverable | Hạng mục bàn giao | Deliverable |
| Version | Phiên bản | Version |
| Internal Review | Duyệt nội bộ | Internal Review |
| Client Review | Chờ khách hàng duyệt | Client Review |
| Approved | Đã phê duyệt | Approved |
| Changes Requested | Yêu cầu chỉnh sửa | Changes Requested |
| Audit Log | Nhật ký kiểm toán | Audit Log |
