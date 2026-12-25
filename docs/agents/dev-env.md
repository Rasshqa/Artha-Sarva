# Development Environment Notes

Unwritten local/agent gotchas not visible from `package.json` or config files.

## Postgres & Test Isolation

- Default local Postgres (`arthasarva-pg-dev`) runs at `postgresql://arthasarva:arthasarva@127.0.0.1:55432/arthasarva`.
- `pnpm db:migrate` runs SQL migrations only; synthetic **Sesi Sandbox** data seeds lazily per visitor via `ensureSandboxSeeded(ownerScope)` on first workspace/API access (or explicitly for the legacy scope via `pnpm db:reset-demo`).
- Integration tests resolve `TEST_DATABASE_URL ?? DATABASE_URL ?? .../arthasarva_test`. For parallel runs/worktrees, give each run its own DB via `TEST_DATABASE_URL` (Vitest) and `E2E_DATABASE_URL` (Playwright), and pair each worktree with a unique `PLAYWRIGHT_PORT` (`3101`–`3104`).
- If `arthasarva_1`–`arthasarva_4` contain legacy tables without `schema_migrations`, drop/recreate the `public` schema before migrating.
- Scope integration test `COUNT(*)` and row assertions by `owner_scope` (because `resetDemoData()` only resets `DEFAULT_DEMO_OWNER_SCOPE`).
- Set `USE_STUB_GEMINI=true` for deterministic offline tests and `FORCE_LOCAL_AUTH=true` when running Playwright or local auth tests against a checkout whose `.env.local` configures live Supabase Auth.
- `playwright.config.ts` sets `USE_STUB_GEMINI=true` and `FORCE_LOCAL_AUTH=true` automatically, and runs `next start` (requires `pnpm build` first) when `CI=true`.

## Parallel Subagents, Worktrees & UI Gotchas

- Create isolated checkouts with `git worktree add -b <branch> <path> <base>` rather than `Workspace: "share"` (unsupported here), then run `pnpm install --frozen-lockfile` inside each new worktree.
- Fetch GitHub issues one per call or filter with `--jq '{number,title,body}'` to avoid stdout truncation when reading multiple issues.
- `motion` v15's `useReducedMotion()` snapshots once on mount and does not update reactively on media-query changes; use `usePrefersReducedMotion()` from `src/components/arva/use-arva-motion.ts`.
