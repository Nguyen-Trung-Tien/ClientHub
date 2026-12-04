# Contract Sync Rules

1. **ErrorCode Parity:**
   - Danh sách `errorCode` chuẩn nằm tại `docs/04-api-contract.md` (Section 2) và `.agents/skills/nestjs-drizzle-module/resources/error-codes.json`.
   - Mọi `errorCode` phải có bản dịch tương ứng trong `errors` namespace của cả `vi` và `en`.
2. **Locale Parity (`vi.json` <-> `en.json`):**
   - Cấu trúc object lồng nhau giữa `vi.json` và `en.json` phải khớp 100% ở mọi cấp (không thừa, không thiếu key).
3. **Zero Placeholder Policy:**
   - Các file trong `docs/`, `AGENTS.md`, `.agents/rules/` không được chứa token `TODO` hoặc `TBD`.
