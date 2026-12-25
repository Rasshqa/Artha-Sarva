# Coding Standards

Read during code review (not implementation). Mechanical checks (types, lint, tests) live in `package.json`, `.githooks/pre-commit`, and `.github/workflows/ci.yml`.

## 1. Cross-Entitas & `owner_scope` Ownership

- Enforce **ADR-0003** `owner_scope` isolation (`requireEntityAccess` / `entities.owner_scope`) on every entity-scoped route, query, mutation, preview, export, and integration test assertion.
- Every service and API route that accepts a secondary ID (`sourceDocumentId`, `journalEntryId`, `periodId`, `approvalRequestId`, `anomalyId`, `taxSummaryId`) must verify it belongs to the scoped `entityId` inside the same query or transaction.
- Reject missing or cross-Entitas references with `LedgerError(..., 400)` or `404` — never rely on caller-side filtering.

## 2. Transactional State Transitions

- Lock target rows with `SELECT ... FOR UPDATE` inside `withTransaction` before checking status and inserting/updating downstream rows (`approval_requests`, `tax_summaries`, `accounting_periods`).
- On approval execution (`decideApprovalRequest`), match the target row's expected pre-transition status (e.g., `status = 'PENDING_APPROVAL'`) and throw `409` if zero rows update.
- Reject `EDIT_AND_APPROVE` for non-journal request types (`CLOSE_PERIOD`, `FINALIZE_TAX_SUMMARY`).

## 3. ADR-0001 HITL Gate Integrity

- Verify all 4 HITL-gated tools (`request_post_journals`, `request_correction_journal`, `request_close_period`, `request_finalize_tax_summary`) only create `PENDING` `approval_requests` rows and never directly mutate `POSTED` **Buku Besar**, `TUTUP_BUKU` **Periode Akuntansi**, or `FINALIZED` **Ringkasan Pajak**.
- Keep database immutability triggers (`002_ledger_approvals_audit.sql`) intact; only `resetDemoData()`, `resetSandboxData()`, and `purgeExpiredSandboxes()` use `SET LOCAL app.allow_demo_reset = 'true'`.

## 4. Untrusted Input & Export Boundaries

- **Uploads:** Enforce size caps, validate MIME/enum values with Zod or explicit allowlists (return `400`/`413`, never cast raw strings into SQL CHECK errors).
- **Archives/Parsers:** Bounds-check offsets/lengths against buffer size, cap entry count and total decompressed bytes, and pass `maxOutputLength` to `inflateRawSync`.
- **Local storage:** Validate path segments and assert resolved paths remain inside the storage root.
- **CSV exports:** Neutralize formula-injection prefixes (`/^[=+\-@\t\r]/`) on string cells while preserving numeric types.

## 5. Error & Stream Boundaries

- Map PostgreSQL `22P02` (malformed UUID) to HTTP `400` in `handleApiError`.
- Guard `ReadableStream` `enqueue`/`close` against client aborts (`cancel()`), and flush trailing NDJSON buffer lines on stream EOF.

## 6. Module Size

- Keep `src/` files under 800 lines (enforced by ratchet in `scripts/check-guardrails.mjs` / `pnpm check:guardrails`); keep shared domain types explicit without gratuitous casts or silent fallbacks.
