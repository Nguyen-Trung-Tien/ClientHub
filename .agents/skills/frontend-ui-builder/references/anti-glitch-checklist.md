# Anti-Glitch Layout & Motion Checklist

1. **App Shell & Overflow:**
   - App Shell dùng `h-dvh w-full overflow-hidden flex`. Chỉ `<main>` được cuộn (`flex-1 min-w-0 overflow-y-auto overflow-x-hidden`).
   - Mọi `DataTable` phải bọc trong `<div className="w-full overflow-x-auto rounded-xl border">`.
   - Mọi flex child chứa text động phải có `min-w-0` + `truncate` hoặc `line-clamp-*`.
2. **Hydration Mismatch Prevention:**
   - Không đọc `window` hoặc `resolvedTheme` trực tiếp trong render đầu tiên; dùng `mounted` state hoặc CSS variables.
   - Không format `new Date().toLocaleDateString()` không có locale cố định; luôn dùng `useFormatter()` của `next-intl`.
3. **Motion & Performance:**
   - Thời lượng 150–250ms, stagger tối đa 6 item đầu.
   - Root provider bọc `<MotionConfig reducedMotion="user">`.
   - Mọi `AnimatePresence` con phải có `key` ổn định.
4. **Iconography:**
   - 100% dùng `lucide-react` với `strokeWidth={1.75}`. CẤM tuyệt đối Emoji.
