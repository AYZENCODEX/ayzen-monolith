# OKASS Android — progress

## Phase tracker

| Phase | Deliverable | Status |
|---|---|---|
| 0 | Verified repository map and API matrix | **COMPLETE** (source-level; 2026-12-12) |
| 1 | Auth/authorization proof and API contract | **IN PROGRESS** — split into 1A–1D below; **1A COMPLETE** (2026-12-12) |
| 2–14 | See roadmap | NOT STARTED |

## Phase 1 split (one session each)

The roadmap's Phase 1 is too large for one bounded session, so it is run as four sub-phases in the order Phase 0 recommended:

| Sub-phase | Scope | Status |
|---|---|---|
| **1A** | F1: an ID token (and a logout token) must not be accepted as an API access token | **COMPLETE** (source + tests; see below) |
| 1B | F2: add explicit `requireAuth` to the 29 implicit routes, **then** scope the two pathless `router.use(requireAuth)` calls; review later routers | NOT STARTED |
| 1C | Auth / wrong-role / owner tests; cross-workspace (IDOR) tests; owner-mutation review | NOT STARTED |
| 1D | Owner decisions F3 (refresh grant), F4 (guardian phone in URL), F5 (audit entries); versioned API contract and response-shape tests | NOT STARTED |

## Snapshot

- Input: `ayzen-monolith-main.zip`, SHA-256 `2f7fe9f6a5df3f548256caaf6edd7068b3f0ec2f3953f78b7daec89cfe9d14d5`.
- The ZIP has no `.git`, so the original branch and commit are **UNVERIFIED**. A throwaway local baseline was used to check that only these two docs changed.
- No `AGENTS.md` or `CLAUDE.md` at the root. Read: `replit.md`, `.agents/memory/MEMORY.md`.
- Repo expects Node 24 (`.nvmrc`) and pnpm 10.26.1. This session had Node 22, no pnpm, no network, no PostgreSQL.

## Android project check and decision

- No Android project: no `AndroidManifest.xml`, `gradlew`, `*.gradle*` or `*.kt` in the ZIP.
- Kotlin + Jetpack Compose is compatible: the app is a plain HTTPS/JSON client.
- Location: `okass-android/` at the root. It is outside the `pnpm-workspace.yaml` globs.
- Application ID: `tech.ayzen.okass` (**provisional**, owner to confirm).

## Request authentication pipeline (traced)

1. `app.ts`: trace and gateway context, security headers, CORS (no `Origin`, as from a native app, is allowed), cookie parser, module request context, body parsers, sanitizers.
2. `/api`: `globalLimiter` → `moduleHostApiGuard` (off by default) → `roleHostApiGate` (off unless `ROLE_HOSTS_ENABLED=1`) → `apiKeyScopeGate` (scoped API keys only) → router. None of these sets `req.user`.
3. `middlewares/auth.ts` `requireAuth` → `getTokenFromReq` (Bearer, then cookie) → `getUserFromToken` (`lib/auth-utils.ts`): API key, session JWT, OIDC access token, external JWT, then opt-in legacy. Sets `req.user`.
4. `lib/coaching-access.ts` `requireCoachingPermission` → `getRequestUser` (`req.user` only) → `loadMembership` → `can(role, permission)` → paused check on writes. The workspace always comes from the server.

Roles are `owner` (all permissions) and `assistant` (a fixed list). The app must require `role === "owner"` from `GET /api/coaching/me`, and must not auto-call `POST /api/coaching/workspace`.

## Authentication decision

**Use OIDC Authorization Code + PKCE (S256) with a public client, in the system browser (Custom Tabs, AppAuth-Android, Apache-2.0).** The server supports it in source: discovery, `/oidc/authorize`, `/oidc/token` with auth method `none`. It has not been run end to end.

Why: the password and step-up (the default `LOGIN_STEP_UP_POLICY` is `always`) stay on AYZEN's own pages.

Owner actions before Phase 3:
1. Register a client through `POST /api/admin/oidc-clients` (dev/admin). It is created public, approved and first-party. Suggested `clientId` `okass-android`, scopes `openid profile email`.
2. Choose the redirect URI. An HTTPS App Link is recommended and needs `/.well-known/assetlinks.json` on that host. A custom scheme such as `tech.ayzen.okass:/oauth2redirect` is accepted by the admin path's validation, but not by dynamic registration.
3. Confirm the production issuer URL (`AYZEN_OIDC_ISSUER` or `APP_URL`).

Fallback (not selected): `/api/auth/login` + step-up + `/api/auth/refresh` gives a 7-day refreshable, revocable session, but the app would handle the password and every step-up method itself.

## Findings (Phase 1 input)

### F1 — An OIDC ID token is accepted as an API access token (high) — **FIXED in 1A** (see "Phase 1A" below)
ID tokens and access tokens use the same key and issuer. `verifyOidcAccessToken` checks RS256, issuer, string `aud`, numeric `sub`, `exp`, `iat`, all of which an ID token has. `getUserFromToken` then grants the user's full role.
**Reproduced** with the repo's `oidc-id-token.ts` and `oidc-access-token-verification.ts`: result `{ok:true, userId:42, scopes:[]}`. The `jsonwebtoken` package was replaced by a small `node:crypto` stand-in, and keys, issuer, logger and scope parser were stubbed. Not run against a live server.
Fix direction: mark access tokens (for example `typ: at+jwt`) and require it; reject ID tokens. Add a regression test.

Related (source only): `requireAuth` checks neither audience nor scopes, so an access token issued to **any** approved client has the user's full `/api` access.

### F2 — Pathless `router.use(requireAuth)` leaks to later routers (high, predicted)
`routes/new-engines.ts:24` and `routes/acie.ts:7` call `router.use(requireAuth)` with no path, and both are mounted with no prefix before the coaching routers. By Express router semantics, every request that reaches them must authenticate. **Not confirmed at runtime** (Express not installable here).

Predicted effects:
- 29 coaching routes, including the console summary, subscription, messages, privacy, tests, notes and invoice PDF, are authenticated only by this side effect.
- Anonymous callers of later public routes get 401, including the Resend, Clerk, coaching gateway and WhatsApp webhooks.

Check on a deployment: `curl -i https://<api-host>/api/webhooks/coaching/whatsapp`. A 401 with `"code":"NO_TOKEN"` confirms it.

**Fix order matters:** first add explicit `requireAuth` to the 29 routes (marked **I** in the matrix), then scope the two `router.use` calls. Doing it the other way round makes those routes return 401 to everyone. Then review every other router mounted after line `router.use(newEnginesRouter)` for the same dependency.

### F3 — No refresh-token grant (affects Phase 3)
`/oidc/token` returns a `refresh_token` but accepts only `grant_type=authorization_code`. Access tokens last 60 minutes. Without a change, the app re-runs the browser authorization each hour (possibly silent while the 7-day web session cookie lives; UNVERIFIED). Smallest change: add a `refresh_token` grant with rotation and revocation. Owner decision for Phase 1.

### F4 — Guardian phone numbers in URL paths (privacy)
`GET /api/coaching/guardians/:phone` puts the phone in the path. `app.ts` logs the path and stores it in `request_metrics.route`.

### F5 — No audit-log entry for money and roster mutations
`coaching-payments`, `-students`, `-batches` and `-ops` never call `writeAudit`. Payments keep `claimedBy`/`verifiedBy` columns only; void keeps a note. Needed before Phase 10.

### F6 — Other notes
- Assistants can read the console summary, which includes dues and collections.
- `loadMembership` picks the lowest workspace ID; a user who is assistant there and owner elsewhere is rejected by an owner-only app.
- `authLimiter` (10 per 15 min per IP) covers login, step-up, authorize and token. One sign-in uses several; hourly re-authorization adds to it.
- Attendance has no version token (last write wins) and saving it can queue guardian alerts.
- "Collected" comes from verified payments in console and revenue, but from paid invoices in `admin/costs`.
- Guardians list is unpaginated.

## Migrations

The boot path runs the `MIGRATIONS` array in `lib/schema-migrations.ts` (from `index.ts`), not the `.sql` files. `lib/migration-registry.ts` is a service-routing matrix, not a database registry. Failed statements are logged and skipped, so applied state on a real database is **UNVERIFIED**.

Name-level comparison of files 130–152 (tables, indexes, added columns, constraints):
- 132–141, 143–147, 150–152: all names present.
- 142: constraint `coaching_notes_visibility_chk` not found.
- 148, 149 (Nexta): not present. Outside OKASS scope.

This does not compare column definitions.

## Roadmap corrections

- Console summary is `/api/coaching/console/summary`.
- coaching-core now has 133 tests (roadmap says 117).
- The runtime migration list is not the `migrations/` folder.
- Subscription, bills, messages, privacy and similar routes do not declare auth themselves (F2).

## Tests run

| Command | Result |
|---|---|
| `cd packages/coaching-core && node --test` | exit 0; tests 133, pass 133, fail 0, skipped 0 |
| `cd artifacts/api-server && tsx --test src/lib/<file>` for `coaching-okas-fixes` (5), `coaching-okas-invoice-fixes` (7), `coaching-okas-ten-fixes` (3), `okas-load-foundations` (4), `okas-source-regressions` (7) `.test.ts` | each exit 0; 26 pass, 0 fail |
| same for `coaching-gateway.db.test.ts`, `okas-regressions.db.test.ts` | **BLOCKED**: exit 1, packages `drizzle-orm` / `pg` not installed; no database |
| API typecheck | **BLOCKED**: dependencies not installed |
| F1 probe (temporary, not committed) | 1 pass: ID token accepted |

To finish the blocked checks: `pnpm install --frozen-lockfile`, `pnpm --filter @workspace/api-server typecheck`, then `test:okas-regressions` and `test:coaching-gateway-db` against a disposable database (see `replit.md`).

## UNVERIFIED

Live behavior of any endpoint; production host and environment flags; web login `return_to` through step-up; database time zone and applied migrations; some request and nested response shapes (marked in the matrix).

## Changed files

Phase 0: `docs/OKASS_ANDROID_PROGRESS.md`, `docs/OKASS_ANDROID_API_MATRIX.md` (new).

Phase 1A:
- `artifacts/api-server/src/lib/oidc-access-token.ts` (typ header, exported constant)
- `artifacts/api-server/src/lib/oidc-access-token-verification.ts` (typ check, `wrong_token_type`)
- `artifacts/api-server/src/lib/auth-utils.ts` (comment only)
- `scripts/src/test-oidc-access-token-type.ts` (new, 14 tests)
- `docs/changes/CHANGES_OKASS_ANDROID_PHASE_1A.md` (new)
- `docs/OKASS_ANDROID_PROGRESS.md` (this file)

## Phase 1A — F1 token-type separation (2026-12-12)

**Status: COMPLETE** against the acceptance wording for this sub-phase: the fix is in source, a regression test fails on the original code and passes on the fixed code, and the existing tests that can run here show identical results before and after. Not yet run with the real `jsonwebtoken` package or against a live server (see "Blocked").

### What was wrong (widened from Phase 0)
`verifyOidcAccessToken()` checked RS256, issuer, string `aud`, numeric `sub`, `exp`, `iat`. Three artifacts satisfy that, all signed with the same key and issuer:
1. **ID token** (`oidc-id-token.ts`) — the Phase 0 finding.
2. **Back-channel logout token** (`oidc-logout-propagation.ts`, `buildLogoutTokenClaims`) — **new in 1A (F1b)**. It has `iss`, `sub`, `aud`, `iat`, `exp`. It is deliberately sent to third-party relying parties' logout URLs, so any such party could replay it as a Bearer token for the user it names, for its 2-minute life (`LOGOUT_TOKEN_TTL_SECONDS = 2 * 60`, `oidc-logout-propagation.ts:226`).
3. The real access token.

`getUserFromToken()` (`auth-utils.ts`) turns a passing result into the user's full role. The same verifier is used by userinfo, scope enforcement, introspection, revocation and `POST /auth/module/oidc`, so all of them had the same gap.

### Fix
- `oidc-access-token.ts`: new exported constant `ACCESS_TOKEN_JWT_TYP = "at+jwt"`; `issueOidcAccessToken()` now signs with JOSE header `typ: "at+jwt"` (RFC 9068 §2.1). Claims, key, TTL, `aud`, `iss`, `scope` unchanged.
- `oidc-access-token-verification.ts`: `jwt.verify(..., { complete: true })`; **after** signature, issuer and expiry pass, the header `typ` must be `at+jwt` or `application/at+jwt` (case-insensitive). Otherwise `{ ok: false, reason: "wrong_token_type" }`. Checking after verification keeps the existing, more specific reasons (`expired`, `invalid_signature`, `unknown_kid`) for those cases and means the `typ` seen was written by this server.
- `auth-utils.ts`: comment only (it claimed no discriminator existed).
- Nothing else changed: no route, DB, migration, env var or web behavior. No new dependency.

### Deploy impact (owner action: none, but know this)
Access tokens minted **before** the deploy have no `typ` and are rejected. They live at most 60 minutes (`ACCESS_TOKEN_TTL_SECONDS`), so each signed-in OIDC client (Sylo, Wisp, etc.) re-authenticates once. There is no Android app yet, so none is affected. To avoid even that, accept typ-less tokens for one hour after deploy — **not done on purpose**: it would keep F1 open for that hour.

### Tests
| Command | Result |
|---|---|
| `tsx scripts/src/test-oidc-access-token-type.ts` (new, 14 tests) on **fixed** code | exit 0; pass 14, fail 0 |
| same file on the **original** two source files (the import of the new constant removed from a throwaway copy) | exit 1; pass 5, fail 9 — ID token, ID token with nonce, logout token, typ-less token, `typ: JWT`, `logout+jwt`/`id_token`/empty typ, and the two Bearer-gate cases are all accepted |
| `tsx scripts/src/test-oidc-userinfo.ts` | exit 0; pass 17, fail 0 (before and after) |
| `tsx scripts/src/test-oidc-id-token.ts` | exit 0; pass 15, fail 0 (before and after) |
| `tsx scripts/src/test-oidc-token-introspection.ts` | exit 0; pass 8, fail 0 (before and after) |
| `test-oidc-access-token`, `-id-token-hint`, `-scope-enforcement`, `-phase4-exit`, `-middleware-rollout` | 1, 1, 3, 2, 7 failures — **identical set before and after the fix**, so not caused by it. Causes: stand-in limits (`require is not defined` inside a helper of the existing access-token test under tsx; HS256 not supported by the stand-in) and tests that call the now-async `requireOidcScope()` without `await` (stale since Phase 10b) |
| `node scripts/validate-w1-p4.mjs`, `validate-hybrid-identity-1-15.mjs` | exit 0 |
| `node scripts/validate-w1-p2.mjs` | exit 1 **before and after**: module CHECK list lacks `nexta` (outside OKASS scope) |

Tests 2, 3 and 4 of the new file are the database-free regression guards. Tests 13–14 (Bearer gate) need a "token not revoked" answer to fail on the original code; with no database the revocation lookup fails closed and would return 401 anyway, so those two prove the gate only where the revocation table is reachable.

### Blocked (reported as BLOCKED, not PASS)
- **Real `jsonwebtoken` not installed** (no network, no pnpm). Everything above ran against a small `node:crypto` stand-in for `sign`/`verify`/`decode` (RS256 only), plus stubs for `@workspace/db`, `drizzle-orm`, `pino`. It is not in the deliverable. The fix relies on two library behaviors: the `header` sign option overrides `typ`, and `verify(..., { complete: true })` returns `{ header, payload }`. Both are documented library behavior, but **unconfirmed here**.
- API typecheck (`pnpm --filter @workspace/api-server typecheck`) — dependencies not installed.
- `getUserFromToken()` end to end and the Express chain (needs a database).

To finish: `pnpm install --frozen-lockfile`; `pnpm --filter @workspace/api-server typecheck`; `pnpm --filter @workspace/scripts oidc:test-suite` (the new file matches the `test-oidc-*.ts` glob; package name UNVERIFIED — use `cd scripts && npx tsx src/test-oidc-access-token-type.ts` if it differs). Live check after deploy: send an `id_token` as `Authorization: Bearer` to `GET /api/coaching/me` — expect 401 `INVALID_TOKEN`; a fresh access token — expect 200 or 404 `needsSetup`.

### New observations (not fixed; not in 1A scope)
- **F7** — `requireAuth` still checks neither audience nor scope, so an access token issued to **any** approved client (for example a token minted for `sylo`) has the user's full `/api` access, coaching included. The Android client ID will be first-party, but the gap applies to every client. Owner/design decision for 1B/1D: enforce an allow-list of client IDs per route family, or a dedicated scope for the coaching API.
- **F8** — `verifyIdTokenHint()` (RP-initiated logout) does not check token type, so an access token is accepted as an `id_token_hint`. Low risk (the hint only identifies whose logout is requested and is corroborated against the caller's own session), left unchanged.
- The existing tests named above are stale or broken independent of this work and should be repaired in a separate, small change.

## Next phase

**1B** — F2, in this order: add explicit `requireAuth` to the 29 routes marked **I** in the matrix; then scope the two pathless `router.use(requireAuth)` calls (`routes/new-engines.ts:24`, `routes/acie.ts:7`); then review every router mounted after `router.use(newEnginesRouter)` for the same dependency. Confirm on a deployment with `curl -i https://<api-host>/api/webhooks/coaching/whatsapp` first if possible. Owner decision wanted for F7 before 1D.
