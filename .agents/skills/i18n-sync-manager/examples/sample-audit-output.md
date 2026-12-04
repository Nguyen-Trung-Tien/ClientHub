# Sample Audit Output

## Pass Case
```text
[PASS] Cross-check & i18n audit passed (18 errorCodes, 11 tables, 3 skills, 0 broken paths, 0 placeholders).
```

## Fail Case
```text
[FAIL] Missing errorCode "DELIVERABLE_LOCKED" in docs/04-api-contract.md
[FAIL] Key "deliverables.approveSuccess" exists in vi.json but missing in en.json
[FAIL] Found forbidden placeholder (TODO/TBD) in docs/05-design-system-and-ux.md
```
