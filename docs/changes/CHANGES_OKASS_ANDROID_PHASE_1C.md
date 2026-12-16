# OKASS Android — Phase 1C (owner gates and tenant scope)

Tests and a test-only harness. No product code changed.

- Harness: `artifacts/api-server/src/lib/test-support/coaching-harness/` (loader hook, Express/drizzle/db/token stubs, request runner).
- `coaching-route-gates.test.ts` (1C-X): unauthenticated / wrong-role / owner / paused-workspace gates for all 120 coaching routes.
- `coaching-tenant-scope.test.ts` (1C-Y): every tenant query is constrained to the caller's workspace; client-supplied workspace ids are never used.
- `package.json`: `test:coaching-gates`.

Run: `pnpm --filter @workspace/api-server test:coaching-gates` (17 tests).
Limits: no real Express, drizzle or PostgreSQL. See docs/OKASS_ANDROID_PROGRESS.md, "Phase 1C".
