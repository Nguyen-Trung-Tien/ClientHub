# Rule 02: UI/UX & Design System Standards

Áp dụng cho **toàn bộ** mã nguồn trong `frontend/`. Tham chiếu chi tiết tại `docs/05-design-system-and-ux.md`.

## 1. Anti-Glitch Layout (Chống vỡ khung & scroll kép)
- **App Shell:** Khung chính dùng `h-dvh w-full overflow-hidden flex`. Chỉ vùng `<main>` được phép cuộn (`flex-1 min-w-0 overflow-y-auto overflow-x-hidden`).
- **CẤM** đặt `overflow-x: scroll` trên `body` hoặc tạo thanh cuộn ngang toàn trang.
- Mọi phần tử con trong Flex/Grid chứa text dài hoặc bảng **BẮT BUỘC** có `min-w-0`, kèm `truncate` hoặc `line-clamp-*`.
- Bảng dữ liệu (`DataTable`) phải bọc trong container có `overflow-x-auto` cục bộ để không đẩy vỡ layout ngoài.

## 2. Visual & Iconography (Tactile Minimalism)
- **CẤM TUYỆT ĐỐI Emoji** trong giao diện, button, toast, empty state hay badge (chỉ dùng icon từ `lucide-react`, không chèn ký tự emoji Unicode).
- Mọi icon **BẮT BUỘC** dùng `lucide-react` với `strokeWidth={1.75}` (size chuẩn `16px` trong button/badge, `20px` trong sidebar/header).
- Tuân thủ Z-index scale chuẩn (`Sticky Header: 20`, `Drawer: 40`, `Modal: 50`, `Popover/Dropdown: 60`, `CommandPalette: 70`, `Toast: 80`).
- Tôn trọng `prefers-reduced-motion`: dùng `<MotionConfig reducedMotion="user">` ở root provider.

## 3. Internationalization (i18n `vi` <-> `en`)
- **CẤM** hardcode bất kỳ chuỗi hiển thị nào cho người dùng (label, placeholder, error message, confirm text, date format) trong component.
- 100% text đi qua `next-intl` (`useTranslations` / `getTranslations`).
- Mọi key mới thêm vào `messages/vi.json` **PHẢI** được thêm đồng thời với cấu trúc y hệt vào `messages/en.json`.
- Ngày giờ từ API (UTC ISO-8601) phải format bằng `useFormatter()` của `next-intl` theo locale và timezone người dùng.

## 4. Tái sử dụng & 4 Trạng thái UI Bắt buộc
- **CẤM** tự viết lại `<button>`, `<input>`, `<dialog>`, `<table>` thô nếu đã có trong `components/ui/` hoặc `components/shared/`.
- Mọi màn hình/widget có dữ liệu bất đồng bộ **PHẢI** xử lý đủ 4 trạng thái:
  1. **Loading:** Dùng `Skeleton` khớp hình dạng nội dung (tránh layout shift CLS).
  2. **Empty:** Dùng `EmptyState` (icon Lucide + tiêu đề + mô tả + CTA nếu có quyền).
  3. **Error:** Hiển thị thông báo lỗi thân thiện map từ `errorCode` + nút `Retry`.
  4. **Success:** Render dữ liệu với animation nhẹ (150–250ms).
- Chống Hydration Mismatch: Theme (`next-themes`) và Locale không được gây khác biệt DOM giữa Server và Client ở lần render đầu tiên.
