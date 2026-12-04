# Anti-Glitch Layout & Motion Checklist

1. **App Shell & Overflow:**
   - Chỉ `<main>` được cuộn (`overflow-y-auto overflow-x-hidden`).
   - Mọi `DataTable` phải bọc trong `<div className="w-full overflow-x-auto rounded-xl border">`.
   - Mọi flex child chứa text động phải có `min-w-0`.
2. **Hydration Mismatch Prevention:**
   - Không đọc `window` hoặc `resolvedTheme` trực tiếp trong render đầu tiên; dùng `mounted` state hoặc CSS variables.
   - Không format `new Date().toLocaleDateString()` không có locale cố định; luôn dùng `useFormatter()` của `next-intl`.
3. **Motion & Performance:**
   - Thời lượng 150–250ms, stagger tối đa 6 item đầu.
   - Mọi `AnimatePresence` con phải có `key` ổn định.
