# Development Environment Notes

Unwritten local/agent gotchas not visible from `package.json` or config files.

## Postgres & Test Isolation

- Default local Postgres (`arthasarva-pg-dev`) runs at `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva`.
- `pnpm db:migrate` runs SQL migrations only; synthetic demo data seeds lazily via `ensureDemoSeeded()` on first app/API access (or explicitly via `pnpm db:reset-demo`).
- Integration tests resolve `TEST_DATABASE_URL ?? DATABASE_URL ?? .../arthasarva_test`. For parallel runs/worktrees, give each run its own DB via `TEST_DATABASE_URL` (Vitest) and `E2E_DATABASE_URL` (Playwright).
- Set `USE_STUB_GEMINI=true` for deterministic tests and offline demo runs without a Gemini API key.

## Parallel Subagents & Worktrees

- Create isolated checkouts with `git worktree add -b <branch> <path> <base>` rather than `Workspace: "share"` (unsupported here).
- Fetch GitHub issues one per call or filter with `--jq '{number,title,body}'` to avoid stdout truncation when reading multiple issues.
