# Example Output of audit-contract.mjs

## Passing run
```text
$ node .agents/skills/contract-sync-audit/scripts/audit-contract.mjs
[PASS] Contract & governance audit passed (18 errorCodes verified, 0 placeholders).
```

## Failing run (when a new errorCode is added without updating i18n)
```text
$ node .agents/skills/contract-sync-audit/scripts/audit-contract.mjs
[FAIL] Missing vi.errors.PROJECT_ARCHIVED in i18n-template.json
[FAIL] Missing en.errors.PROJECT_ARCHIVED in i18n-template.json
```
