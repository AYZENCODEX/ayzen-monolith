# Coaching app: Phase 0 + 1A + 1B + 2 + 3A + 3B + 4A (complete, one package)

Copy everything in this zip into the repo root (same paths). Do NOT also apply the older phase zips: this one contains them (latest versions).

## Edits to existing files (merged snippets in `wiring/`)
1. `lib/db/src/schema/index.ts` -> add `wiring/db-schema-index.append.txt` (5 lines).
2. `artifacts/api-server/src/lib/schema-migrations.ts` -> paste `wiring/schema-migrations.append.txt` inside `MIGRATIONS`, before the closing `];` (migrations 132-137, in order).
3. `artifacts/api-server/src/routes/index.ts` -> add `wiring/api-routes-index.append.txt` (7 imports, 7 `router.use`).
4. `artifacts/api-server/package.json` dependencies and `artifacts/ayzen/package.json` devDependencies -> `"@ayzen/coaching-core": "workspace:*"`.
5. `artifacts/ayzen/src/lib/route-config.tsx` -> paste `wiring/route-config.append.txt` (the `lazy` line at the top, the routes inside `USER_ROUTES`).
6. `artifacts/api-server/src/index.ts` -> `wiring/api-server-index.phase4a.append.txt` (starts the daily invoice cron).
7. `pnpm install`, `pnpm typecheck`, `pnpm --filter @ayzen/coaching-core test` (63 tests should pass).

## What works
- Phase 0: 3-dot drawer, owner/assistant roles, workspace setup.
- Phase 1A-1B: batches, enroll students, capacity check, student list/search/filter.
- Phase 2: syllabus topics, daily target, Batch Progress vs schedule.
- Phase 3A: daily attendance (present/absent/late + minutes), guardian alert queue.
- Phase 3B: Presence report (absent / repeat late / per-student performance, by batch and date range).
- Phase 4A: monthly invoices (nightly cron), Payment Batch, Due List, cash claim + verify, Invoices list. Owner-only.
Details per phase: `docs/PHASE2_README.md`, `docs/PHASE3A_README.md`, `docs/PHASE3B_README.md`, `docs/PHASE4A_README.md`.

## Not verified
Only the 63 `coaching-core` tests were run. No Postgres, no `pnpm install`, no browser here: SQL, drizzle queries, routes and React screens are untested on a real install. Expect small typecheck fixes.

## Next: Phase 4B (gateway + webhook + invoice PDF), then Phase 5 (n8n + WhatsApp)
Still needs you (not code): WhatsApp Business account + Meta verification; payment gateway merchant application.
