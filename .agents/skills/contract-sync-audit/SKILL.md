---
name: contract-sync-audit
description: Audit consistency across ClientHub specifications, Backend error codes, Frontend i18n locale files (vi/en), and documentation to prevent contract drift and placeholder leakage.
---

# Contract Sync Audit Skill

Sử dụng skill này sau khi chỉnh sửa `docs/04-api-contract.md`, `backend/` error codes, hoặc `frontend/messages/*.json`.

## Workflow Thực thi
1. Chạy script kiểm tra tự động từ thư mục gốc repository:
   ```bash
   node .agents/skills/contract-sync-audit/scripts/audit-contract.mjs
   ```
2. Nếu script báo thiếu key i18n hoặc lệch `errorCode`, đối chiếu `references/sync-rules.md` và cập nhật đồng bộ `docs/04-api-contract.md`, `resources/error-codes.json`, `frontend/messages/vi.json` và `en.json`.
3. Kiểm tra lại bằng `exit code 0` trước khi hoàn tất task.

## Constraints
- Mọi `errorCode` mới phải có mặt ở cả 3 nơi: `docs/04-api-contract.md`, `resources/error-codes.json`, và `errors.*` trong `vi.json` + `en.json`.
- Không để `TODO` hoặc `TBD` trong bất kỳ file đặc tả `docs/` hay `.agents/` nào.
