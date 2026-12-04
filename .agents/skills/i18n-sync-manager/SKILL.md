---
name: i18n-sync-manager
description: Audit consistency across ClientHub specifications, Backend error codes, Frontend i18n locale files (vi/en), database table names, and documentation paths to prevent contract drift and placeholder leakage.
---

# i18n Sync Manager Skill

Sử dụng skill này sau khi chỉnh sửa `docs/`, `AGENTS.md`, `.agents/rules/`, `backend/` error codes, hoặc `frontend/messages/*.json`.

## Workflow Thực thi
1. Chạy script kiểm tra & đối chiếu chéo tự động từ thư mục gốc repository:
   ```bash
   node .agents/skills/i18n-sync-manager/scripts/audit-contract.mjs
   ```
2. Nếu script báo thiếu key i18n, lệch `errorCode`, thiếu tên bảng DB, hoặc đường dẫn hỏng, đối chiếu `references/sync-rules.md` và cập nhật đồng bộ `docs/04-api-contract.md`, `backend-module-builder/resources/error-codes.json`, `frontend-ui-builder/resources/i18n-template.json`, `frontend/messages/vi.json` và `en.json`.
3. Kiểm tra lại bằng `exit code 0` trước khi hoàn tất task.

## Constraints
- Mọi `errorCode` mới phải có mặt ở cả 3 nơi: `docs/04-api-contract.md`, `backend-module-builder/resources/error-codes.json`, và `errors.*` trong `vi`/`en` i18n.
- Không để các placeholder chưa hoàn thiện trong bất kỳ file đặc tả `docs/` hay `.agents/` nào.
- Mọi đường dẫn `docs/*` và `.agents/*` được tham chiếu trong `AGENTS.md` và `docs/` phải tồn tại thực tế.
