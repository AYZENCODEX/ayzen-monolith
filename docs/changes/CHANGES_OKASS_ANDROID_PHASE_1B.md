# OKASS Android — Phase 1B: explicit auth, then scoped auth (F2)

## Problem
`routes/new-engines.ts` and `routes/acie.ts` called a pathless `router.use(requireAuth)` and are mounted with no prefix, so it ran for every request that reached them. 29 coaching routes relied on that side effect for `req.user`, and public routes mounted later (webhooks, share links, OAuth callback) were predicted to answer 401 to anonymous callers. Not confirmed at runtime.

## Change
- `requireAuth` added to the 29 routes in `coaching-console`, `-gateway` (2), `-billing`, `-messages` (3), `-privacy`, `-tests`, `-notes`. Webhook routers untouched.
- `new-engines.ts` / `acie.ts`: auth scoped to `/new-engines` and `/acie`.
- `api-keys.ts`: `requireAuth` on `GET /api-keys/scopes` so it stays non-anonymous.
- `lib/route-auth-pipeline.test.ts`: 6 structural tests, including a pinned list of 20 intended-public routes.

## Compatibility
Deploy all of it together. Scoping alone would 401 the 29 routes. Webhooks, token share links, the vault OAuth callback and invite links become reachable anonymously (intended). Confirm `RESEND_WEBHOOK_SECRET` is set first (F9).

## Rollback
Revert the 10 route files; no data to undo.
