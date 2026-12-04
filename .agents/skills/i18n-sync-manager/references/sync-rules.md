# Contract, i18n & Cross-Check Sync Rules

1. **ErrorCode Parity (1-1-1):**
   - `docs/04-api-contract.md` (Section 2)
   - `.agents/skills/backend-module-builder/resources/error-codes.json`
   - `.agents/skills/frontend-ui-builder/resources/i18n-template.json` (`vi.errors` & `en.errors`)
   - Khi `frontend/messages/vi.json` và `en.json` tồn tại, 100% key giữa `vi` và `en` phải khớp cấu trúc và chứa đủ toàn bộ `errorCodes`.
2. **Database Table Parity (11 Bảng):**
   - `users`, `refresh_tokens`, `projects`, `project_members`, `milestones`, `deliverables`, `deliverable_versions`, `deliverable_attachments`, `comments`, `notifications`, `audit_logs`.
   - Tất cả 11 bảng phải được đặc tả đầy đủ trong `docs/03-database-design.md`.
3. **Path & Placeholder Hygiene:**
   - Không có `TODO`, `TBD`, `FIXME` trong `AGENTS.md`, `docs/`, `.agents/rules/`, `.agents/skills/`.
   - Không có Emoji trong `docs/` hoặc `.agents/`.
   - Mọi đường dẫn `docs/...` và `.agents/...` được nhắc đến phải tồn tại trên đĩa.
