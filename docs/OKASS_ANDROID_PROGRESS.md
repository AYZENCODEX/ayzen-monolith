# OKASS Android — progress

## Phase tracker

| Phase | Deliverable | Status |
|---|---|---|
| 0 | Verified repository map and API matrix | **COMPLETE** (source-level; 2026-12-12) |
| 1 | Auth/authorization proof and API contract | **IN PROGRESS** — split into 1A–1D below; **1A, 1B, 1C, 1D-X, 1D-Y COMPLETE** (2026-12-12); items needing Express/PostgreSQL stay BLOCKED (list at the end of 1D-Y) |
| 2 | Native Android foundation | **COMPLETE** — 2A COMPLETE (2026-12-13); 2A–2D COMPLETE (CI, 2026-12-13); Phase 2 gate passed |
| 3 | AYZEN authentication, owner guard, workspace bootstrap | **IN PROGRESS** — Parts 3A–3D code written; Gradle build, device run and live sign-in **UNVERIFIED** (Phase 3 gate NOT passed) (see below) |
| 4 | Design system, navigation and app shell | **IN PROGRESS** — Part 4A code written, build/previews **UNVERIFIED** (see below) |
| 5 | Dashboard | **IN PROGRESS** — Parts 5A–5D code written (see below) |
| 6 | Students and guardian directory | **IN PROGRESS** — Parts 6A, 6B-1 to 6B-4 and 6C-1 code written; device checks **NOT RUN** (see below) |
| 7–14 | See roadmap | NOT STARTED |

## Phase 1 split (one session each)

The roadmap's Phase 1 is too large for one bounded session, so it is run as four sub-phases in the order Phase 0 recommended:

| Sub-phase | Scope | Status |
|---|---|---|
| **1A** | F1: an ID token (and a logout token) must not be accepted as an API access token | **COMPLETE** (source + tests; see below) |
| **1B** | F2: add explicit `requireAuth` to the 29 implicit routes, **then** scope the two pathless `router.use(requireAuth)` calls; review later routers | **COMPLETE** (source + structural tests; see below) |
| **1C** | Auth / wrong-role / owner tests (**1C-X**); cross-workspace (IDOR) tests (**1C-Y**); owner-mutation review | **COMPLETE** at the route-gate and query-shape level; DB-backed cases **BLOCKED** (see below) |
| **1D-X** | F7 client allow-list, F10 platform-admin-only plan changes, F4 guardian lookup by id | **COMPLETE** (source + tests; typecheck BLOCKED) |
| **1D-Y** | F3 refresh-token grant, F5 audit entries, versioned API contract + response-shape tests | **COMPLETE** (source + tests; typecheck and DB runs BLOCKED) |

## Snapshot

- Input: `ayzen-monolith-main.zip`, SHA-256 `2f7fe9f6a5df3f548256caaf6edd7068b3f0ec2f3953f78b7daec89cfe9d14d5`.
- The ZIP has no `.git`, so the original branch and commit are **UNVERIFIED**. A throwaway local baseline was used to check that only these two docs changed.
- No `AGENTS.md` or `CLAUDE.md` at the root. Read: `replit.md`, `.agents/memory/MEMORY.md`.
- Repo expects Node 24 (`.nvmrc`) and pnpm 10.26.1. This session had Node 22, no pnpm, no network, no PostgreSQL.

## Android project check and decision

- **Superseded by Part 2A:** `okass-android/` now exists. At Phase 0 time there was no Android project: no `AndroidManifest.xml`, `gradlew`, `*.gradle*` or `*.kt` in the ZIP.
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

### F2 — Pathless `router.use(requireAuth)` leaks to later routers (high, predicted) — **FIXED in 1B** (see "Phase 1B" below)
`routes/new-engines.ts:24` and `routes/acie.ts:7` call `router.use(requireAuth)` with no path, and both are mounted with no prefix before the coaching routers. By Express router semantics, every request that reaches them must authenticate. **Not confirmed at runtime** (Express not installable here).

Predicted effects:
- 29 coaching routes, including the console summary, subscription, messages, privacy, tests, notes and invoice PDF, are authenticated only by this side effect.
- Anonymous callers of later public routes get 401, including the Resend, Clerk, coaching gateway and WhatsApp webhooks.

Check on a deployment: `curl -i https://<api-host>/api/webhooks/coaching/whatsapp`. A 401 with `"code":"NO_TOKEN"` confirms it.

**Fix order matters:** first add explicit `requireAuth` to the 29 routes (marked **I** in the matrix), then scope the two `router.use` calls. Doing it the other way round makes those routes return 401 to everyone. Then review every other router mounted after line `router.use(newEnginesRouter)` for the same dependency.

### F3 — No refresh-token grant (affects Phase 3) — **FIXED in 1D-Y**
`/oidc/token` returns a `refresh_token` but accepts only `grant_type=authorization_code`. Access tokens last 60 minutes. Without a change, the app re-runs the browser authorization each hour (possibly silent while the 7-day web session cookie lives; UNVERIFIED). Smallest change: add a `refresh_token` grant with rotation and revocation. Owner decision for Phase 1.

### F4 — Guardian phone numbers in URL paths (privacy) — **PARTLY FIXED in 1D-X** (by-link route added for Android; web still uses the phone route)
`GET /api/coaching/guardians/:phone` puts the phone in the path. `app.ts` logs the path and stores it in `request_metrics.route`.

### F5 — No audit-log entry for money and roster mutations — **PARTLY FIXED in 1D-Y** (gaps listed in "Phase 0 refresh")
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

Phase 1B:
- `artifacts/api-server/src/routes/{coaching-console,coaching-gateway,coaching-billing,coaching-messages,coaching-privacy,coaching-tests,coaching-notes}.ts` (explicit `requireAuth` on 29 routes)
- `artifacts/api-server/src/routes/new-engines.ts`, `acie.ts` (auth scoped to `/new-engines`, `/acie`)
- `artifacts/api-server/src/routes/api-keys.ts` (`requireAuth` on `GET /api-keys/scopes`)
- `artifacts/api-server/src/lib/route-auth-pipeline.test.ts` (new, 6 tests)
- `docs/changes/CHANGES_OKASS_ANDROID_PHASE_1B.md` (new), `docs/OKASS_ANDROID_API_MATRIX.md` (29 rows I→E), this file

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

## Phase 1B — F2 explicit auth, then scoped auth (2026-12-12)

**Status: COMPLETE** against the acceptance wording for this sub-phase: the 29 implicit routes now authenticate themselves, the two pathless calls are scoped, every router mounted after them was reviewed, and a regression test fails on the original code (5 of 6) and passes on the fixed code (6 of 6). Express, a database and the API typecheck are not available in this sandbox, so nothing here was run against a live server (see "Blocked").

### What changed (and in what order)
1. **Explicit auth first.** `requireAuth` added, in the repo's usual form `router.get(path, requireAuth, handler)`, to all 29 routes in `coaching-console` (1), `coaching-gateway` (2: invoice PDF, gateway-link), `coaching-billing` (5), `coaching-messages` (3), `coaching-privacy` (6), `coaching-tests` (8), `coaching-notes` (4), plus the import in each file. The two webhook routers that live in `coaching-gateway.ts` and `coaching-messages.ts` were **not** touched.
2. **Then scope.** `routes/new-engines.ts`: `router.use(requireAuth)` → `router.use("/new-engines", requireAuth)`. `routes/acie.ts`: → `router.use("/acie", requireAuth)`. All 47 and 7 routes in those files are under those prefixes (checked by the test).
3. **One extra line, deliberately.** `GET /api-keys/scopes` had no guard (a static list of scope ids and labels). It gets `requireAuth` so it keeps answering anonymous callers with 401, as it did while the leak existed. Without it, scoping would have made it public by accident.

Both changes ship in the **same deploy**. The order only matters if they are deployed separately: scoping first would answer 401 to everyone on those 29 routes; explicit auth first is harmless. Code changed: 10 existing files, +1 test. No route path, handler body, DB, migration, env var, dependency or web-client behavior changed.

### Review of every router mounted after the leak point
`routes/index.ts` has 58 mount lines after `router.use(newEnginesRouter)` (515 route declarations scanned); routers mounted before it were never reached by the leak. A scan listed every route whose own arguments contain no authenticator (`requireAuth`, `requireDev`, `requireAdmin`, `requireRoles`, `requireSessionAuth`, `requireMcpApiKey`) and that is not covered by a path-scoped one. Result: **21 distinct routes** (the first scan printed 24 lines because it listed the two webhook routers twice). One of them, `GET /api-keys/scopes`, got a guard (see above); the other **20** are pinned in the test as intended-public. **None reads `req.user`, `getRequestUser` or `requireCoachingPermission` in its guards**, so none depended on the leak for identity.

How deeply each was checked: I **read the code** for the coaching gateway and WhatsApp webhooks and their signature helpers, the Clerk and Resend webhooks, the vault OAuth callback and its helper, `shared.ts`, `mcp.ts`, the student-invite header and the student-app factory. I **did not read** the handlers of the finance receipt/invoice/payment-agreement links, the finance SMS webhook or the emergency-access links; those are classified only by "token in the path, no identity read in the guards". They are outside OKASS and should get their own review.

| Routes | Why public (as classified) | Evidence |
|---|---|---|
| `POST /webhooks/coaching/gateway` | HMAC-SHA256 over the raw body, constant-time compare; 503 if gateway unconfigured | `coaching-gateway.ts`, `lib/coaching-gateway.ts` |
| `GET\|POST /webhooks/coaching/whatsapp` | verify-token handshake / HMAC; `verifyWhatsappSignature` returns false with no secret | `coaching-messages.ts`, `lib/coaching-wa.ts` |
| `POST /webhooks/clerk/:module` | Svix signature per module; 404 when no secret | `clerk-webhook.ts` |
| `POST /webhooks/resend/inbound` | Svix signature **only if a secret is configured** — see **F9** | `resend-webhook.ts` |
| `GET /vault/backup/cloud/:provider/callback` | OAuth redirect from Google/Dropbox; signed `state` carries the user (documented in `cloud-connection.ts`) | `vault/application/backup/cloud-connection.ts` |
| `GET /shared/apps` | routing metadata; documented as public discovery | `shared.ts` |
| `GET\|POST /portal/invites/:token`, `/claim` | one-time token, `publicLimiter`, no student data | `student-invite.ts` |
| `GET /finance/receipt/:token` (+`/pdf`), `GET /finance/invoices/public/:token` (+`/pdf`), `GET /finance/payment-agreements/public/:token` (+`/evidence-pdf`) | share links by token | `finance.ts`, `finance-invoices.ts` |
| `POST /finance/ai/sms-webhook/:token` | per-user token in the path | `finance.ts` |
| `GET\|POST /emergency-access/view\|confirm/:token` | beneficiary link by token | `emergency-access.ts` |
| `GET\|DELETE /mcp` | answers 405 only; `POST /mcp` has its own `requireMcpApiKey` | `mcp.ts` |

The token-link and webhook routes are **designed** to be anonymous. If F2 behaves as predicted, they were answering 401 to every anonymous caller (a Resend or Clerk delivery, a shared receipt, an emergency-access link, the OAuth return). This deploy **turns them back on**. That is the intended behavior, but it is a visible change; see "Deploy notes".

The test pins this list, so adding an anonymous route later fails the test until someone updates the list on purpose. `createStudentAppRouter` (not a plain router file) takes `auth: requireAuth` and applies it to all 6 of its routes.

### New finding
**F9 — Resend inbound webhook accepts unsigned payloads when no signing secret is set (medium; becomes reachable by this fix).** `routes/resend-webhook.ts` (about lines 72–87) verifies the Svix signature only `if (cfg.webhookSecret)`; otherwise it logs a warning and processes the payload ("lets you smoke-test"). The secret comes from the stored Resend config or `RESEND_WEBHOOK_SECRET`. While the leak answered 401 this was masked; after 1B an anonymous caller can post fake delivery events or inbound mail into the Resend handler if no secret is configured. **Owner action before deploy:** confirm the secret is set in production. **Proposed (not done, outside the OKASS scope of 1B):** fail closed when `NODE_ENV=production` and no secret exists, in 1D or a separate change.

### Other observations
- Anonymous requests to **unknown** `/api/...` paths probably go from 401 `NO_TOKEN` to the normal 404, because nothing authenticates them any more. UNVERIFIED (the not-found handler was not traced).
- F7 is **unchanged and still open**: `requireAuth` checks neither audience nor scope. Needs your decision before 1D.
- The route/ownership baseline (`scripts/src/ownership-gate-baseline.json`) keys on route text, which did not change.

### Tests
| Command | Result |
|---|---|
| `cd artifacts/api-server && tsx --test src/lib/route-auth-pipeline.test.ts` (new, 6 tests) on **fixed** code | exit 0; pass 6, fail 0 |
| same file with only the `routes/` changes stashed (original route files) | exit 1; pass 1, fail 5: pathless call found, scoping absent, 29 routes lack `requireAuth`, public-route list differs, `/api-keys/scopes` unguarded. The webhook test passes on both, as expected |
| `cd packages/coaching-core && node --test` | exit 0; tests 133, pass 133, fail 0 |
| `tsx --test` for `coaching-okas-fixes` (5), `-invoice-fixes` (7), `-ten-fixes` (3), `okas-load-foundations` (4), `okas-source-regressions` (7) | each exit 0; 26 pass, 0 fail |
| `esbuild --loader=ts` syntax parse of all 11 changed/new `.ts` files | all parse (syntax only; **not** a typecheck) |
| `git diff --check` | clean |

What the new test proves: the **shape** of the source (no pathless authenticator in any later router, scoped prefixes, 29 guards present, an exact reviewed list of unauthenticated routes). It does **not** prove runtime behavior; Express was not installable here, so a request was never sent.

### Blocked (reported as BLOCKED, not PASS)
- **API typecheck** (`pnpm --filter @workspace/api-server typecheck`): dependencies not installed. Inserting a middleware argument is the pattern used in `coaching-payments.ts`, so I expect no type change, but that is **unconfirmed**.
- **`scripts/src/check-ownership-gate-coverage.ts`**: exits with module-not-found (`typescript` not installed). Not run.
- **The 1A OIDC scripts** (`test-oidc-access-token-type.ts` and the three that passed in 1A): they now fail with `Cannot find package 'jsonwebtoken'`, with or without the 1B changes. 1A ran them against a `node:crypto` stand-in that was not shipped. Not rerun, so 1A's 14/14 is **not re-confirmed in this session**. 1B changes no OIDC file.
- **Live request behavior** and the DB-backed tests (`coaching-gateway.db.test.ts`, `okas-regressions.db.test.ts`): no server, Express or PostgreSQL.

To finish: `pnpm install --frozen-lockfile`; `pnpm --filter @workspace/api-server typecheck`; `cd artifacts/api-server && tsx --test src/lib/route-auth-pipeline.test.ts`; `pnpm --filter @workspace/scripts route-integration:check-ownership-gate-coverage`.

### Deploy notes
Pre-deploy: confirm `RESEND_WEBHOOK_SECRET` (or the stored Resend config secret) is set (F9). Optional baseline: `curl -i https://<api-host>/api/webhooks/coaching/whatsapp` (predicted before: 401 `NO_TOKEN`).

Post-deploy, expect:
- `GET /api/coaching/console/summary` with no token: 401 `NO_TOKEN`. With an owner access token: 200.
- `GET /api/new-engines/...` and `GET /api/acie/health` with no token: 401.
- `GET /api/webhooks/coaching/whatsapp` with no token: 503 `not_configured` or 403 `forbidden`, **not** 401 `NO_TOKEN`. `POST /api/webhooks/coaching/gateway` with no signature: 503 or 401 `Bad signature`.
- `GET /api/api-keys/scopes` with no token: 401.
If the anonymous webhook calls still answer 401 `NO_TOKEN`, the leak predicted in F2 was not what happened in production, and this change is hardening only.

## Owner decisions (recorded 2026-12-12, after 1B)

| Finding | Decision | Plan for 1D |
|---|---|---|
| F7 audience/scope | **Specific**: an allow-list of client IDs | Coaching routes accept an OIDC access token only if its `aud` is in an allow-list (start with `okass-android`; the web session and API keys are unaffected). Other approved clients such as `sylo` get 403 on `/api/coaching/*`. |
| F3 refresh grant | **Owner's choice: "whichever is better" → add it** | `grant_type=refresh_token` on `/oidc/token`: public client, bound to `client_id`, rotation on every use, reuse of an old token revokes the family, revoked on logout. Avoids hourly re-login on the phone. |
| F5 audit entries | **Left to me → add them** | `writeAudit` for payment verify/reject/void/reissue, invoice generation, bill pay, subscription change, student and batch create/edit/archive. Additive only, no phone numbers or amounts beyond ids in the detail, same transaction where the route already has one. Must land before Phase 10. |
| F9 Resend webhook | **No change** | Accepted risk, left open. Mitigation is operational: keep `RESEND_WEBHOOK_SECRET` set. Not touched in 1D. |
| F4 guardian phone in URL | **Not answered** | Default unless you object: Android never uses `GET /guardians/:phone`; 1D adds a lookup by guardian id (or a POST body) and the old route stays for the web client. |

## Phase 1C — owner gates and tenant scope (2026-12-12)

**Status: COMPLETE** for what can run without Express or PostgreSQL. **BLOCKED**: every check that needs a real database (below).

### Method (test-only harness, no product code changed)
`artifacts/api-server/src/lib/test-support/coaching-harness/` is a loader hook plus stubs. It loads the **real** `routes/coaching*.ts`, `requireAuth`/`getRequestUser`, `requireCoachingPermission` and `can()`. It replaces only the edges: Express (a recording router), drizzle and `@workspace/db` (a stub that records each query's tables, WHERE tree, inserted values and raw SQL, and answers only the membership lookup), and token verification (a token-to-user table). Express, `drizzle-orm` and `@workspace/db` are stubbed even when installed, so no test opens a socket. Run: `pnpm --filter @workspace/api-server test:coaching-gates`.

### 1C-X — authentication, wrong role, owner (`coaching-route-gates.test.ts`, 12 tests)
Pins all 120 coaching routes (permission, `write` flag, 3 public webhooks, 3 auth-only bootstrap routes). Proven per route:
- no token / bad token: 401 `NO_TOKEN` / `INVALID_TOKEN`, zero database calls;
- signed in with no workspace: 404 `needsSetup` after one query;
- assistant on an owner-only route: 403 `FORBIDDEN` after one query (no data access); a site-wide `admin` account that is only an assistant here is still denied;
- owner: passes every gate; paused workspace: every `write` route answers 403 `WORKSPACE_PAUSED`;
- every non-GET route is a `write` route, except two reviewed exceptions;
- the workspace id comes from membership; the assistant can mutate only through `notes.manage`, `presence.mark`, `requests.create`, `students.enroll`, `tests.enter`.
Adding, removing or re-permissioning a route fails the test until the table is updated on purpose.

### 1C-Y — cross-workspace (`coaching-tenant-scope.test.ts`, 5 tests)
Runs every route as the owner of workspace 1 with ids that do not exist there (999) and a decoy tenant id (424242) in body, query, params and headers. Result: **0 violations**. Every query on a tenant table (27 tables with `workspaceId`, read from the schema) is constrained to workspace 1; the decoy never appears in any query; no coaching route writes a table without a workspace column; a new workspace's owner is the caller. 112 of 117 non-webhook routes reach at least one tenant query; the other 5 are pinned with reasons (gateway-link and `messages/run` return 503 before any query, `PUT /plans/tiers/:key` reads the shared catalog first, `GET /me` and `POST /workspace` are membership-only).

### Mutation checks (the tests fail when the code is broken)
X: removing `requireAuth` (4 tests fail), an assistant-held permission on invoice/payment mutations (2), dropping `write: true` (1), skipping `can()` (2). Y: archive WHERE without `workspaceId` (fails), create trusting `body.workspaceId` (fails), raw-SQL cost delete without `workspace_id` (fails). **Not caught:** a wrong `workspaceId` inside the notes insert, because the handler asks "is this student/batch mine?" first, the stub returns no row, and the insert is never reached.

### What this does NOT prove (BLOCKED)
- Postgres behaviour: that a foreign id really returns nothing, FK/unique constraints, transactions and row locks.
- Queries a handler issues only after reading a real row (the stub returns none).
- Real JWT/OIDC validation, the Express mount order beyond 1B's structural test, the API typecheck, and the DB suites `coaching-gateway.db.test.ts` / `okas-regressions.db.test.ts`.
To finish: `pnpm install --frozen-lockfile`, `pnpm --filter @workspace/api-server typecheck`, then the two DB suites against a disposable database, plus an owner-A-reads-workspace-B-id test per resource (students, batches, invoices, payments, teachers, requests, notes).

### Owner-mutation review (what was actually checked)
Checked for every mutation: permission, paused-workspace block, workspace taken from membership, tenant filter on the queries reached. Read in source: invoice/payment actions (`mutate()` requires `payments.verify` + `write`, invoice row locked in a transaction), `bills/generate` (idempotent per workspace and month, `writeAudit`), workspace creation (idempotent per owner). **Not reviewed** (still needed before Phase 10): transaction boundaries and idempotency of the other money routes, and audit entries (F5).

### New findings
- **F10 — an owner can set their own plan price and limit.** `PUT /coaching/plans/tiers/:key` (`plans.manage`) accepts `priceBdt` 0 to the maximum and a student limit; the override feeds the quote. The unused `plans.override` permission suggests a separate platform-side permission was intended. **Owner decision needed:** customer-facing by design, or platform-only? Android will not expose it in v1.
- **F11 — an owner can mark their own AYZEN bills and orders paid.** `POST /coaching/bills/:id/pay` and `PATCH /coaching/admin/orders/:id` (`billing.pay`, status `paid`) have no platform-side verification step. Same decision; Android v1 shows bills read-only.
- **F12 — permission names do not match the action.** `DELETE /tests/:id` is gated by `messaging.send`; teacher and cost writes use `admin.view`. Today both are owner-only; granting `admin.view` to an assistant later would also open the writes.
- **F13 — `POST /coaching/workspace` is open to any signed-in user** (by design: it creates their own empty workspace). Android must never call it; an OIDC token from any approved client can (see F7).
- F6 is now pinned by a test: assistants can read the console summary.

### Tests run
| Command | Result |
|---|---|
| `pnpm --filter @workspace/api-server test:coaching-gates` (same command via `tsx --import <register.mjs> --test`) | exit 0; tests 17, pass 17, fail 0 |
| `tsx --test src/lib/route-auth-pipeline.test.ts` (1B) | exit 0; 6 pass |
| `cd packages/coaching-core && node --test` | exit 0; 133 pass |
| `git diff --check` | clean |
| API typecheck, DB suites | **BLOCKED** (no dependencies, no database) |

### Changed files (1C)
`artifacts/api-server/src/lib/test-support/coaching-harness/{register.mjs,hooks.mjs,runner.mjs,stubs/*}`, `artifacts/api-server/src/lib/coaching-route-gates.test.ts`, `artifacts/api-server/src/lib/coaching-tenant-scope.test.ts`, `artifacts/api-server/package.json` (one script), `docs/changes/CHANGES_OKASS_ANDROID_PHASE_1C.md`, this file. No route, handler, migration or dependency changed.

## Owner decisions on F10 and F11 (recorded 2026-12-12, after 1C)

| Finding | Decision | Effect |
|---|---|---|
| F10 plan price / limit | **Platform administrator only** | Implemented in 1D-X. The workspace owner can read the tiers but gets 403 `PLATFORM_ADMIN_ONLY` on `PUT /coaching/plans/tiers/:key`; `canAdjust` is true only for a site-wide `admin`. The admin acts on the workspace they are a member of (no cross-workspace admin route yet). Overrides already stored stay in force. |
| F11 owner marks own bills/orders paid | **"hai"** — read as: keep as is | No code change. **Confirm this reading** (if you meant "block it", say so; it goes into 1D-Y). Android v1 shows bills read-only. |

## Phase 1D-X — client allow-list, admin-only plans, guardian lookup by id (2026-12-12)

**Status: COMPLETE** at source and harness-test level. API typecheck and DB-backed runs are **BLOCKED** (no dependencies, no database); only the new pure module `lib/coaching-client-policy.ts` was type-checked (`tsc --strict`, clean).

### F7 — client allow-list
- `lib/coaching-client-policy.ts`: an OIDC access token is allowed on coaching routes only if its client id is in `COACHING_OIDC_CLIENT_IDS` (unset or empty = `okass-android`). Sessions, API keys and legacy tokens are not restricted.
- `lib/coaching-access.ts`: new `requireCoachingCaller`; `requireCoachingPermission` uses it. `routes/coaching.ts` (`/plans`, `/me`, `/workspace`) uses it too. Refusal: 403 `CLIENT_NOT_ALLOWED`, zero queries.
- **Deploy impact:** any other approved OIDC client (for example `sylo`) that calls `/api/coaching/*` now gets 403. Set `COACHING_OIDC_CLIENT_IDS` (for example `okass-android,okass-tablet`) before deploy if more clients are meant to use it. Register the client as `okass-android` (Phase 3) or the allow-list must name the id you choose.

### F10 — platform-admin-only plan changes
`PUT /coaching/plans/tiers/:key` still requires `plans.manage` (assistants get `FORBIDDEN`), then refuses anyone who is not a site-wide `admin`. `GET /coaching/plans/tiers` reports `canAdjust` accordingly. **Deploy impact:** the web "adjust plan" control (`pages/coaching/plan-tiers.tsx`) disappears for owners.

### F4 — guardian page by link id
New `GET /coaching/guardians/link/:id` (`guardian.view`): the id must belong to the caller's workspace, the phone is read server-side, and the page is built by the same function as the by-phone route (refactored into `sendGuardianPage`, behaviour unchanged). The guardian list now also returns `linkId`. The by-phone route stays for the web client.

### Tests
| Command | Result |
|---|---|
| `pnpm --filter @workspace/api-server test:coaching-gates` | exit 0; tests 22, pass 22, fail 0 (12 gate + 5 tenant-scope from 1C, plus 5 new: F7 x3, F10, F4) |
| `git diff --check` | clean |

Mutation checks (each makes the named tests fail): allow-list check disabled; `/coaching/plans` skipping the client check; platform-admin gate removed; `canAdjust` ignoring the admin; by-link lookup without the workspace filter.

### Changed files (1D-X)
`artifacts/api-server/src/lib/coaching-client-policy.ts` (new), `lib/coaching-access.ts`, `routes/coaching.ts`, `routes/coaching-ops.ts`, the two test files, the harness (`tableRows`, test-only), `docs/OKASS_ANDROID_API_MATRIX.md`, this file, `docs/changes/CHANGES_OKASS_ANDROID_PHASE_1D_X.md`.

## Phase 1D-Y — refresh grant, audit trail, API contract (2026-12-12)

**Status: COMPLETE** at source and harness-test level. API typecheck and every PostgreSQL-backed check are **BLOCKED** (no dependencies, no database here).

### F3 — refresh-token grant (`POST /oidc/token`, `grant_type=refresh_token`)
- Rotation on every use: redeeming consumes the token (one atomic `UPDATE ... SET revoked_at = NOW() WHERE token_hash AND client_id AND revoked_at IS NULL AND expires_at > NOW() RETURNING`) and issues a new access token and a **new** refresh token. No schema change: a rotated token is a revoked one.
- Reuse detection: presenting an already-consumed token is refused (`invalid_grant`) and revokes every live refresh token of that client **and user** (`oidc.refresh.reuse_detected` is logged). Cost: a user signed in on two phones with the same client loses both. A different client replaying a token cannot touch the owner's sessions.
- Scope may narrow, never widen (`invalid_scope`); the rotated token keeps the originally granted scopes. A client mismatch or unknown client never consumes the token. If the new refresh token cannot be stored, the answer degrades to access-token-only.
- Logout: Android calls the existing `POST /oidc/revoke` with its refresh token (public client, no secret); tested end to end with the grant.
- Discovery now advertises `["authorization_code","refresh_token"]`; the two scripts that pin the list were updated (`test-oidc-discovery-metadata` 20 pass; `test-oidc-conformance` has 3 failures that also fail on the untouched baseline).
- Known limits: the refresh lifetime is 30 days **per token**, so an active session slides indefinitely (no absolute cap yet); a client that loses the response of a successful refresh and retries is treated as reuse and must sign in again; the user's account status is not re-checked on refresh (the code grant does not check it either).

### F5 — audit trail
`writeAudit` now also records: `invoices.generated`, `invoice.created`, `payment.claimed`, `invoice.marked_paid`, `invoice.voided`, `payment.confirmed`, `payment.rejected`, `student.created`, `student.updated`, `enrollment.created`, `enrollment.updated`, `batch.created`, `batch.updated`, `batch.archived`, `batch.unarchived` (bill generation/payment and subscription changes already had entries). Detail holds ids, a period or a status only; a test forbids phone numbers, names, notes and student money in the detail. Entries are written **after** the mutation commits and are best effort (a failed audit write is logged, never a 500), as `lib/coaching-audit.ts` already worked. Not audited yet: teachers, discounts, expenses, messaging settings, support tickets.

### Versioned API contract
`docs/contracts/okass-android-api.v1.json` (version 1.0.0): 37 owner-facing endpoints, conventions (Dhaka calendar days, UTC timestamps, whole-taka integers, nullable rule, limit/offset pagination), the error envelope and every error code, the status enums, and the top-level response keys per endpoint. `coaching-android-contract.test.ts` ties it to the code: every endpoint is a real authenticated route; the keys equal what the route's `res.json` literals send (a rename fails); 20 endpoints are called for real on an empty workspace and checked for keys **and** value types; enums equal the core's; every error code is sent by the code and the live gates answer in the documented envelope. Depth is **top-level keys**; nested objects (for example the fields inside `student` or `invoice`) are pinned by each screen's phase (5-12) as it consumes them.

### Bug found and fixed along the way
`coaching-tests.ts` used the UTC date as "today", so between 00:00 and 06:00 in Dhaka a test dated today was rejected with "Test date cannot be in the future". It now uses `todayInDhaka()`; a test pins it. (`lib/coaching-inbound.ts` still builds a reminder dedupe key from the UTC date; harmless, left alone.)

### Decisions applied
F10 admin-only (1D-X). **F11 left as is** (decided "better" by me on your "hai"): owners can still mark their own AYZEN bills paid; it is now audited (`bill.paid`). Say so if you want it blocked.

### Tests run
| Command | Result |
|---|---|
| `pnpm --filter @workspace/api-server test:coaching-gates` (five files) | exit 0; tests 46, pass 46, fail 0 |
| `tsx src/test-oidc-discovery-metadata.ts` (scripts) | 20 pass |
| `tsx src/test-oidc-conformance.ts` (scripts) | 25 pass, 3 fail (same 3 fail on the untouched baseline) |
| `git diff --check` | clean |
Mutation checks (tests fail when broken): no cascade on reuse; claim ignoring `revoked_at`; scope widening allowed; no new refresh token; dropping an audit call; renaming a response key; adding a status to the core; changing a documented type; renaming an error code. One mutation was equivalent (client-mismatch labelling), see test comments.

### Changed files (1D-Y)
`lib/oidc-token-request.ts`, `lib/oidc-refresh-tokens.ts`, `routes/oidc-token.ts`, `lib/oidc-discovery.ts`, `routes/coaching-payments.ts`, `coaching-students.ts`, `coaching-batches.ts`, `coaching-tests.ts`; scripts `test-oidc-conformance.ts`, `test-oidc-discovery-metadata.ts`; new tests `oidc-refresh-grant`, `coaching-audit-coverage`, `coaching-android-contract`; test support (`coaching-route-table.ts`, `source-shapes.mjs`, OIDC stubs); `docs/contracts/okass-android-api.v1.json`; `package.json` script; docs.

## Phase 1 — overall

**COMPLETE** at the level this environment can prove: unauthenticated, wrong-role and owner gates for all 121 coaching routes; tenant scope of every query the handlers issue; the three F decisions implemented; a versioned contract tied to the code. **BLOCKED until a machine with dependencies and PostgreSQL** (do before Phase 3 ships):
1. `pnpm install --frozen-lockfile` then `pnpm --filter @workspace/api-server typecheck` (none of the edited TypeScript routes has been compiled; only `coaching-client-policy.ts` was type-checked).
2. The two DB suites (`coaching-gateway.db.test.ts`, `okas-regressions.db.test.ts`) and the OIDC scripts under `scripts/src/test-oidc-*` that need a database.
3. A DB-backed cross-tenant test per resource (owner of workspace A requests an id from workspace B), and a true concurrent refresh redemption test (two parallel requests, exactly one wins).
4. Register the `okass-android` public client (PKCE, redirect URI scheme, scopes) and set `COACHING_OIDC_CLIENT_IDS` accordingly (Phase 3).

## Next phase

**Phase 2** — native Android foundation and reproducible build.

## Part 2A — Gradle skeleton (2026-12-13)

Added `okass-android/`: `settings.gradle.kts`, empty root `build.gradle.kts`, `gradle/libs.versions.toml` (no entries yet), Gradle wrapper 9.8.2 (bin, `distributionSha256Sum` pinned), `.gitignore`, `.gitattributes`. No monolith build or install file changed.

| Check | Result |
|---|---|
| Distribution and wrapper JAR SHA-256 against gradle.org/release-checksums | match |
| `./gradlew help` in a clean clone, empty `GRADLE_USER_HOME` | BUILD SUCCESSFUL. `services.gradle.org` is blocked in the session, so the temporary clone's wrapper URL pointed to the same verified ZIP on disk; the committed URL is unchanged and its download is UNVERIFIED |
| Ignore rules (`local.properties`, `*.jks`, `keystore.properties`, APK, `.gradle/`) | ignored |

No Android plugin is applied yet, so no Android SDK was needed. Part 2B needs `dl.google.com` (Google Maven) and an Android SDK. JDK used: 21.

Next part: 2B — Kotlin, Compose, Hilt and modules.

## Phase 0 refresh (2026-12-13)

Source-only check of the branch with Phase 1 and 2A on `main` at `4fc29d7`. No endpoint was called.

- API matrix: all 118 `coaching*.ts` route declarations (method and path) are listed.
- F3: `POST /oidc/token` handles `grant_type=refresh_token`.
- F4: `GET /coaching/guardians/link/:id` exists. `GET /coaching/guardians/:phone` remains and the web app calls it.
- F5: payments, students, batches, billing, notes and privacy routes call `writeAudit`. `coaching-ops.ts` calls it nowhere, so these are still unaudited: batch merge, student migrate, plan tiers, teachers and assignments, absence and backup requests, admin costs, orders and support. Resolve before Parts 7B, 10 and 11 expose them.
- Earlier "Tests run" and "UNVERIFIED" entries describe the original ZIP session.

## Part 2B — Kotlin, Compose, Hilt and modules (2026-12-13)

**Status: COMPLETE.** Built and tested in GitHub Actions (the authoring session could not reach the build repositories).

- Modules: `:app` (Hilt application, one Compose activity) and `:core:designsystem` (`OkassTheme`, Material 3 defaults). Other core modules are added when a part needs them.
- Versions: AGP 9.5.3 (built-in Kotlin), Kotlin 2.4.21, KSP 2.3.13, Hilt 2.60.1, Compose BOM 2026.12.00, activity 1.13.0. JDK 17 or newer.
- `compileSdk` 37.1 (Compose 1.13 requires it), `targetSdk` 37, `minSdk` 26.
- Kotlin stays on 2.4.x because Hilt 2.60.1's metadata reader does not cover 2.5.
- **Provisional, owner to confirm:** application ID `tech.ayzen.okass`, `minSdk` 26.
- Tests: one JVM test (theme), one instrumented launch test (needs a device; not part of `test`). `kotlinx-coroutines-test` is added with the first coroutine code.
- Optional CI: `.github/workflows/okass-android.yml` runs `assembleDebug test` on changes under `okass-android/`.

| Check | Result |
|---|---|
| Version catalog references, XML parse | OK (static only) |
| `git diff --check` | clean |
| `./gradlew assembleDebug test` (CI, commit `7a8782e`) | PASS |
| `connectedDevDebugAndroidTest` (CI emulator, API 35) | PASS |

Next: 2C.

## Part 2C — Build configs, theme and navigation shell (2026-12-13)

**Status: COMPLETE.** Built in GitHub Actions; the dev build installed and its launch test task passed on an API 35 emulator.

- Flavors `dev`, `staging`, `prod` (dimension `environment`), each with `BuildConfig.API_BASE_URL`. dev and staging get an ID suffix and their own label.
- API URLs, overridable with `-Pokass.devApiBaseUrl`, `-Pokass.stagingApiBaseUrl`, `-Pokass.prodApiBaseUrl`:
  - dev `http://10.0.2.2:3000` (cleartext allowed for 10.0.2.2 and localhost in dev only; port 3000 is an assumption)
  - staging `https://staging.invalid` (no staging server exists)
  - prod `https://api.ayzen.tech` (**PROVISIONAL**, the server code's default; owner to confirm it is live and serves `/api/coaching/*`)
- Theme and launch screen use the web console's brand colours; launcher icon is the web okass mark. The dark palette is derived (the web console has none).
- Shell: top bar and `NavHost` with one route, `home`. No routes for unbuilt features.
- CI has a second job that runs the instrumented launch test on an emulator.

| Check | Result |
|---|---|
| Static: catalog, XML, resource references, YAML, `git diff --check` | OK |
| `./gradlew assembleDebug test` (CI, commit `7a8782e`) | PASS |
| `connectedDevDebugAndroidTest` (CI emulator, API 35, commit `7a8782e`) | PASS |

CI note: on `80f9508` the push-event emulator job failed twice to resolve the Kotlin Compose plugin while the other jobs resolved it; cause not determined. The workflow now builds before booting the emulator and runs once per PR push.

Still open: the owner confirms the production API URL, application ID and `minSdk`. `AYZEN CI` fails on the same job names on `main`.

Next: 2D — lint/format tasks and `docs/ANDROID_BUILD.md`.

## Part 2D — Quality tasks and build doc (2026-12-13)

**Status: COMPLETE.**

- Format: Spotless 8.12.0 with ktlint 1.8.0 (`spotlessCheck`, `spotlessApply`), rules in `okass-android/.editorconfig`.
- `qualityCheck` = format check, Android lint and unit tests. CI runs it, then `assembleDebug`, and uploads the dev debug APK.
- `docs/ANDROID_BUILD.md`: setup, commands, environments, CI.

## Phase 2 gate (checked at `9232e63`, GitHub Actions clean checkout)

| Criterion | Result |
|---|---|
| `./gradlew assembleDebug` from a clean checkout | PASS |
| `./gradlew test` | PASS (run through `qualityCheck`) |
| Installs and launches on an emulator | PASS (`connectedDevDebugAndroidTest`, API 35) |
| No production secrets, signing keys or paid SDKs | PASS (review of `okass-android/`) |
| Monolith install/build scripts unchanged by Phase 2 | PASS |

Not checked: a physical phone, a visual review of the screens, and `docs/ANDROID_BUILD.md` followed by hand on a new machine.

Open for the owner: production API URL, application ID, `minSdk` 26.

Next: Phase 3, Part 3A. Before it: register the OIDC client `okass-android`, choose the redirect URI and confirm the issuer URL.

## Part 3A — OIDC sign-in with PKCE (2026-12-13)

**Status: PARTIAL.** The sign-in code is written and checked as far as this environment allows. The roadmap's done-condition (a real account completes the browser flow and receives tokens) is **BLOCKED** on owner actions and a real build. Branch `feat/okass-android-phase-02-foundation`; pushed together with 3B (commit `432d552`).

**Flow used (Phase 0/1 verified in source, not run end to end):** OIDC Authorization Code + PKCE S256, public client `okass-android`, system browser, scopes `openid profile email`. Library: AppAuth-Android 0.11.1 (Apache-2.0; the newest published release, 2022 — unmaintained upstream, so watch for Android-version issues). AppAuth generates `state`, `nonce` and the PKCE verifier, checks `state` on return, and validates the ID token (issuer, audience, expiry, nonce) against the discovery document. No client secret, no password endpoint, no mock login.

**Added**
- `okass-android/core/auth` (new module): `AuthConfig` (issuer must be https; plain http only for `localhost`/`10.0.2.2` in dev), `AuthTokens` (`toString` never prints a token), `SignInGateway` contract, `AppAuthSignInGateway` (discovery, browser intent, code exchange; staging/prod refuse an issuer different from the configured one), `AuthFailureClassifier`.
- App: `SignInViewModel`, `SignInScreen`/`SignInRoute`, `SessionHolder` (tokens in memory only), `AuthModule` (Hilt), sign-in as the start route, then home. Build config per flavor: `OIDC_ISSUER_URL`, `OIDC_REDIRECT_URI`, `OIDC_CLIENT_ID`, and the AppAuth redirect scheme placeholder (the application ID).
- Catalog: `appauth` 0.11.1, `lifecycle-viewmodel` 2.11.0. `qualityCheck` now includes `:core:auth` lint and tests.
- Tests: `AuthConfigTest`, `AuthTokensTest`, `AuthFailureClassifierTest` (core:auth); `SignInViewModelTest` and two `BuildConfigTest` cases (app); the instrumented launch test now expects the sign-in screen.
- Docs: `docs/OKASS_ANDROID_OIDC_SETUP.md` (exact owner configuration), `docs/ANDROID_BUILD.md` (sign-in settings).

**Not in 3A (by design):** secure token storage, restore, refresh and logout (3B); `/coaching/me` and the owner guard (3C); diagnostics screen and device tests (3D). Tokens live in memory, so closing the app means signing in again.

| Check | Result |
|---|---|
| ktlint 1.8.0 (the version Spotless uses) with `okass-android/.editorconfig` on all `okass-android` `*.kt` and `*.gradle.kts` | exit 0, no findings |
| `AuthConfig` + `AuthTokens` compiled with kotlinc 2.4.21 and the assertions of `AuthConfigTest`/`AuthTokensTest` run | all pass |
| `AppAuthSignInGateway` + classifier type-checked with kotlinc 2.4.21 against hand-written stubs of the AppAuth 0.11.1 signatures (read from the 0.11.1 tag) | compiles; stubs prove Kotlin usage only, not Android behavior |
| `SignInViewModel` + `SessionHolder` run with stand-ins for Compose state, ViewModel and Hilt, using the scenarios of `SignInViewModelTest` | all pass |
| `./gradlew qualityCheck`, `assembleDebug`, emulator launch test | **NOT RUN** — no Android SDK or Google Maven access in this environment. Runs in GitHub Actions once the branch is pushed. |
| Real sign-in with an AYZEN account | **BLOCKED** (owner actions below; also needs a device or emulator) |

**Known risks**
- Compile-time risks I could not rule out without the Android toolchain: AGP 9 DSL `manifestPlaceholders` in product flavors, and AppAuth 0.11.1 with `targetSdk` 37. CI will show either.
- `AuthorizationManagementActivity` and the redirect receiver come from AppAuth's manifest; the lint run may report on them.
- If the server's `iss` differs from the issuer the build was configured with, staging and prod builds stop with a configuration error by design.
- ID token validation checks `iat` within ten minutes of the device clock; a wrong device clock fails sign-in (the message says so).
- The sign-in screen has not been looked at on a device.

**Owner actions (details in `docs/OKASS_ANDROID_OIDC_SETUP.md`)**
1. Confirm the production issuer URL (`AYZEN_OIDC_ISSUER` / `APP_URL`).
2. Register client `okass-android` with the redirect URIs `tech.ayzen.okass:/oauth2redirect` (and `.dev`, `.staging` if used) and scopes `openid profile email`.
3. Make sure `COACHING_OIDC_CLIENT_IDS` allows `okass-android` and that the Phase 1 changes are deployed.
4. Confirm the application ID `tech.ayzen.okass` (the redirect scheme follows it).

Next: push the branch and read the CI result, complete the owner actions, then try a real sign-in. After that, Part 3B (token storage and session lifecycle).

## Part 3B — Secure token storage and session lifecycle (2026-12-13)

**Status: PARTIAL.** Code and unit tests are written and the pure logic is run here. The Gradle build, lint, instrumented test and a real refresh/logout against the server have **not** run: CI is blocked (see "CI blocked"). Pushed to PR 86 as `d3d82a8`.

**Server behavior this follows (Phase 1D-Y, read in `routes/oidc-token.ts`, `oidc-revoke.ts`, `oidc-discovery.ts`)**
- Every refresh spends the refresh token and issues a new one. Presenting a spent token revokes every refresh token of that user on the client. The client therefore: stores the new session before using it; never keeps a spent token (a refresh answer without a new `refresh_token` leaves the session without one); runs one refresh at a time; removes the old file if the new one cannot be written.
- Every refresh failure is `400`. Only `invalid_grant` ends the session. Network, timeout, 5xx, unreadable answers and client misconfiguration keep it, with a 15 s cool-down.
- Logout: `POST <revocation_endpoint>` (from discovery) with `token`, `token_type_hint`, `client_id`; `200` always. The endpoint must have the issuer's own scheme, host and port or no token is sent.

**Added**
- `core/auth`: `SessionManager` (restore, `accessToken()`, `onAccessTokenRejected()`, `signOut()`, listeners), `SessionStore`/`FileSessionStore` (atomic write of one encrypted file), `SecretBox`/`AesGcmSecretBox` (AES-256-GCM, random IV, purpose bound as associated data), `AndroidKeystoreKey` (non-exportable Keystore key, no user-auth requirement), `SessionCodec`, `AppAuthTokenService` (refresh grant through AppAuth, RFC 7009 revocation), `RefreshFailureClassifier`, `RevocationRequest`, `AuthClock`. Shared connection builders extracted from the 3A gateway.
- App: `SessionHolder` (moved to `session/`; background executor, results on main), `SessionViewModel`, start-up waits for restore, a Sign out button, and sign-in notices for expiry/revocation/unreadable storage. `AuthModule` wires it.
- Stored: access token, refresh token, expiry, scope. **Not stored:** ID token. Nothing prints a token (`toString` redacts). Backup is off (`allowBackup=false`).

**Behavior**
| Situation | Result |
|---|---|
| Launch, valid saved session | Signed in, no network |
| Launch, expired access token | Signed in; refreshed on first use |
| Launch, unreadable/lost-key file | File removed, sign-in with notice |
| Refresh `invalid_grant` | Local session and file removed, sign-in with notice |
| Refresh network/server failure | Session kept, `Unavailable`, 15 s cool-down |
| API 401 on an older token | One forced refresh, retry once |
| API 401 on a token issued < 10 s ago | Session ended (no refresh loop) |
| Sign out | Local session and file cleared first, then server revocation of refresh and access token; offline sign-out still works |
| Sign out during a refresh | Late answer discarded, its new refresh token revoked |

**Checks run in this environment**
| Check | Result |
|---|---|
| Kotlin 2.4.21 compile + run of `core/auth` tests (SessionManager, AesGcmSecretBox, SessionCodec, FileSessionStore, RevocationRequest, RefreshFailureClassifier) with a JUnit shim and hand-written AppAuth/Android stubs | 75 pass |
| Mutation checks on `SessionManager` (keep spent token; no refresh lock; ignore late result; keep stale file; end session on any failure; no cool-down; no fresh-token guard; sign-out ordering) | each caught by a test |
| ktlint 1.8.0 with `okass-android/.editorconfig`, all `*.kt`/`*.kts` | clean |
| `./gradlew qualityCheck`, `assembleDebug`, emulator test, app-module unit tests, real device | **NOT RUN** |

**CI blocked.** PR 86 reports `mergeable_state: dirty`: `main` moved (PRs 88–90) and `artifacts/api-server/src/routes/coaching-tests.ts` conflicts in one hunk (`DELETE /tests/:id`: this branch has `requireAuth` + `messaging.send`, `main` has `settings.manage`). GitHub does not start pull-request workflows until that is resolved. It is an authorization decision, so it was not resolved in this session.

**Known risks and limits**
- Compile risks I could not rule out without the Android toolchain: SAM conversion of AppAuth callbacks, Hilt/KSP wiring of `SessionManager`, `AndroidKeystoreKey` on real devices/emulators.
- A refresh whose answer is lost on the network is treated by the server as reuse; the user must sign in again (server limit, noted in 1D-Y).
- Server revocation at sign-out is best effort. If it fails the tokens are gone from the device but stay valid until they expire; no pending revocation is stored, so a secret does not stay on disk after logout.
- AppAuth reports on the main thread, so token calls must never run there (checked; they throw instead of deadlocking).
- No absolute session lifetime: refresh tokens slide for 30 days per token (server side).
- Nothing yet calls `accessToken()` or `onAccessTokenRejected()`; the API client (Phase 5) and `/coaching/me` (3C) will.

Next: resolve the merge conflict and read the CI result; then Part 3C (`/coaching/me`, owner guard, network-failure state).

## Part 3C — Workspace bootstrap and owner guard (2026-12-13)

**Status: PARTIAL.** Code and JVM tests are written; the tests for the new logic pass in a stand-in harness. The Gradle build, Spotless, Android lint, the Compose screen and a call to a real server have **not** run.

**Server behavior followed (read in `routes/coaching.ts`, `coaching-billing.ts`, `lib/coaching-access.ts`, migration 132)**
- `GET /api/coaching/me`: 200 `{workspace:{id,name,planKey,status}, role, nav}`; 404 `needsSetup` when there is no workspace; 403 `CLIENT_NOT_ALLOWED`.
- Workspace status is `active` or `paused`. The roadmap's "suspended workspace" is `paused`.
- `/me` says nothing about expiry. `lapsed` comes from `GET /api/coaching/subscription`, which only the owner may read, so it is called after the role check.

**Added**
- `core/workspace` (new module): `WorkspaceRepository`, `WorkspaceResult`, `HttpWorkspaceRepository`, `HttpApiTransport`, one-retry 401 handling through `SessionManager`, strict response parsing. Dependency: `kotlinx-serialization-json` 1.13.0 (Apache-2.0, tree parser only, no compiler plugin). Retrofit is left for the Phase 5 API client.
- App: `WorkspaceViewModel`, `WorkspaceModule`, `HomeScreen` with one screen per state, explicit `INTERNET` permission.
- `qualityCheck` includes `:core:workspace`.

**States**
| Server answer | Screen |
|---|---|
| owner, active, not lapsed | Workspace name |
| `status` other than `active` | Name plus "Workspace paused" |
| `lapsed: true` | Name plus "Subscription expired" (shown with "paused" if both) |
| subscription unreadable | Name plus "Subscription not checked" |
| role other than `owner` | Owners only |
| 404 `needsSetup` | No workspace yet (the app never creates one) |
| 403 `CLIENT_NOT_ALLOWED` | App not allowed |
| no answer | Can't reach OKASS (session kept) |
| other errors, unreadable body | OKASS has a problem |

The workspace is held in memory only and dropped when the session ends; a late answer is ignored.

**Checks**
| Check | Result |
|---|---|
| `HttpWorkspaceRepositoryTest` (14), `WorkspaceViewModelTest` (5), `SessionHolderTest` (6) with Kotlin 2.0.21 from Gradle's libraries, JUnit 4.13.2 and stand-ins for ViewModel, Compose state and Hilt | 25 pass |
| `HttpApiTransport` against a local Python server: bearer header, 404 body, redirect not followed | as expected |
| `./gradlew qualityCheck`, `assembleDebug`, emulator test, device, live server | **NOT RUN** (no Android SDK; `dl.google.com` refused) |

**Known limits**
- The server picks the lowest workspace id for a user, so an assistant there who owns another workspace is refused (F6).
- The state is read once per session and on "Check again"; later screens must still handle `WORKSPACE_PAUSED` on writes.
- `HomeScreen.kt`, the Hilt wiring and the new module's Gradle file are unchecked until CI runs.

Next: Part 3D (auth tests on a device or emulator, debug diagnostics).

## Part 3D — Auth tests and debug diagnostics (2026-12-13)

**Status: PARTIAL.** Code and JVM tests are written and pass in a stand-in harness. The Gradle build, lint, Compose screens, an emulator/device run and a live sign-in have **not** run, so the Phase 3 gate is **not** passed.

**Added**
- `SessionManager.diagnostics()` and `SessionDiagnostics` (core/auth): in-memory snapshot (state, token present/absent, time to expiry, scope, refresh cool-down). It has no token field, so it cannot leak one.
- `OwnerGuard.kt`: `WorkspaceUiState.ownerWorkspaceOrNull()`. Only a server `Owner` answer opens owner screens; loading, every refusal and every failure keep them closed.
- Debug-only diagnostics (`app/src/debug`): screen + `DiagnosticsReport` (environment, client id, issuer, API, redirect URI, session, token presence and expiry, workspace state, owner guard). The workspace name is not shown. Release (`app/src/release`) has empty stand-ins: no route, no link, no screen code.
- Navigation: any signed-in screen (including diagnostics) now returns to sign-in and clears the back stack when the session ends.

**Tests (new)**
| Test | Covers |
|---|---|
| `SessionManagerTest` +3 | diagnostics have no token values; after sign-out no tokens and storage empty; refresh cool-down shown |
| `OwnerGuardTest` (2) | owner opens; NotOwner, NoWorkspace, AppNotAllowed, SignedOut, both Unreachable and Loading stay closed |
| `DiagnosticsReportTest` (5, `src/testDebug`) | labels, expiry text, workspace name hidden, a real session snapshot contains no token text |

Existing coverage already in place: restore, refresh rotation, expiry, revocation, sign-out (`SessionManagerTest` 35, `SessionHolderTest`, `WorkspaceViewModelTest`, `SignedOutNoticeTest`).

**Checks**
| Check | Result |
|---|---|
| `SessionManagerTest` (38), `OwnerGuardTest` (2), `DiagnosticsReportTest` (5): 45 tests in total, Kotlin 2.0.21 from Gradle's libraries, JUnit 4.13.2, stand-ins for javax.inject and `WorkspaceUiState` | 45 pass |
| `./gradlew qualityCheck`, `assembleDebug`, `testDebug`, `testRelease`, emulator, live server | **NOT RUN** (no Android SDK; `dl.google.com` refused) |

**Known limits**
- `diagnosticsDestination`/`diagnosticsLink` and the release stand-ins are unchecked until a Gradle build compiles both variants.
- Phase 3 gate items still open: real owner sign-in on a device, logout clearing data on a device, expiry/revocation return to sign-in on a device. Owner must register OIDC client `okass-android` and its redirect URI first.

Next: run CI and an emulator pass for the Phase 3 gate; then Phase 4.

## Part 4A — Theme tokens and base states (2026-12-13)

**Status: PARTIAL.** Code and a colour-contrast check are written. The Gradle build, the Compose unit tests, lint and the Android Studio previews have **not** run (no Android SDK; `dl.google.com` refused).

**Added (`core/designsystem`)**
- Tokens: `OkassSpacing` (xs 4 to xxl 32, screenPadding 16) provided by `OkassTheme`; `OkassComponentTokens` (48dp touch target, 360dp state width, progress size); Material 3 `Typography` (heavier titles, system font) and `Shapes` (4 to 24dp).
- Colour fixes: light `secondary` was 4.18:1 against its text colour (needs 4.5:1), so it now uses a deeper emerald. `tertiaryContainer`/`onTertiaryContainer` were the Material default purple, so both themes now define them (used by the offline banner).
- Components (`state/StateComponents.kt`): `LoadingState`, `ErrorState` (retry optional; `retrying` disables the button so a second tap cannot start a second request), `EmptyState` (no red, no retry; optional action), `RetryButton`, `OfflineBanner` (does not replace content; retry only when the caller can retry). Defaults come from the module's `strings.xml`. None accepts an exception or a server message.
- Previews (`state/StatePreviews.kt`): 8 previews in light and dark.

**Checks**
| Check | Result |
|---|---|
| Contrast of every text/container pair in both themes, outline against background, computed from the colour values in `OkassTheme.kt` | 0 failures (all 4.5:1 or better; outline 3:1 or better) |
| Kotlin syntax scan of the new files (Kotlin 2.0.21 front end, unresolved Compose references ignored) | no syntax errors |
| `OkassThemeTest` (contrast, spacing order, touch target, titles) | written; **NOT RUN** |
| `./gradlew qualityCheck`, `assembleDebug`, previews in Android Studio | **NOT RUN** |

**Known limits**
- The existing screens (`HomeScreen`, sign-in) still use their own padding and text styles; moving them to the new components is Part 4B/4C work, not done here.
- No icons: `material-icons` is not a dependency, and none was added.
- Offline detection (knowing when to show the banner) is not part of 4A; the banner only renders what the caller tells it.

Next: Part 4B (adaptive app shell and navigation).


## Part 4B — Adaptive app shell and navigation (2026-12-13)

**Status: PARTIAL (CI passed).** At `1a372e0` the GitHub Actions `OKASS Android` jobs passed: `build` (`qualityCheck`, `assembleDebug`) and `launch` (`connectedDevDebugAndroidTest`, API 35 emulator). Not done: a visual check on phone and tablet emulators or a device. The shell tests force window sizes on one emulator; test logs were not read.

**Added (app module)**
- `navigation/ShellLayout.kt`: width < 600dp bottom bar, 600–839dp rail, 840dp+ permanent drawer; `TopDestination`.
- `navigation/OkassShell.kt`: top bar plus the chosen navigation; safe-drawing insets (cutouts); `selectTab` (Back from a tab goes Home, tab state saved and restored).
- Two tabs, both real screens: Home and Account (`home/AccountScreen.kt`: workspace name, sign out, debug diagnostics). No business placeholders.
- Navigation shows only when the server has answered "owner". Every other state keeps the status screen with Sign out.
- The workspace load now starts from the session effect, so a restored Account tab also loads. Saved tab state is cleared when the session ends.
- Tests: `ShellLayoutTest` (JVM), `OkassShellTest` (instrumented: three widths, Back, saved-state restore).

**Also:** two style-only commits fix ktlint findings in earlier 3x/4A files that would have failed `spotlessCheck` (`DiagnosticsSlot.kt` renamed to `HomeExtra.kt`).

| Check | Result |
|---|---|
| ktlint 1.8.0, all `*.kt` / `*.kts` | clean |
| `ShellLayoutTest` with kotlinc 2.4.21 and a two-method JUnit stand-in | 2 pass |
| `git diff --check` | clean |
| CI `build` and `launch` jobs at `1a372e0` | PASS |
| Visual check on narrow and large emulators, device | **NOT RUN** |

To finish: open the app on a phone and a tablet emulator.

Next: Part 4C (reusable components).

## Part 4C — Reusable components (2026-12-13)

**Status: PARTIAL.** Code and previews are written; see the CI result for the build. Previews have **not** been looked at in Android Studio.

**Added (`core/designsystem/component`)**: `OkassCard`, `MetricTile` (null shows "—"), `ListRow`, `FilterChipRow`, `SearchField`, `ConfirmationDialog` (both buttons disabled while busy), `DateRangeSelector` with `DateRange` (calendar days, no time zone), and light/dark previews for each in `ComponentPreviews.kt`. No screen uses them yet; no new dependency.

**Tests**: `DateRangeTest` (3). Compose and semantics tests are Part 4D.

Next: Part 4D (accessibility and Compose tests, Phase 4 gate).

## Part 4D — Accessibility and Compose tests (2026-12-13)

**Status: PARTIAL.** Code, previews and tests are written and formatted. The Gradle build, lint, the JVM tests and every instrumented Compose test have **not** run (no Android SDK here; `dl.google.com`, `maven.google.com` and `services.gradle.org` all refuse connections). The Phase 4 gate is therefore **not met**.

**Accessibility changes (`core/designsystem`)**
- `SearchField`: the Clear button now has the description "Clear <field label>", so a screen reader says which field it clears.
- `DateRangeSelector`: the button is described as "Date range: <dates>", or "Date range: not selected. Opens a calendar." before a choice.
- Checked in source and left as is: 48dp minimum touch targets (`RetryButton`, `OfflineBanner` retry, `DateRangeSelector`, `ListRow`; chips and text buttons use Material's interactive-size minimum), polite live regions on loading, error and offline states, merged reading of `MetricTile`, `ListRow` and error states, decorative navigation icons (`contentDescription = null`, the label names the destination), `MetricTile` null spoken as "Not available".

**Previews**: all shared components already had light and dark previews (4A, 4C). Added `app/.../navigation/ShellPreviews.kt`: the shell at 360dp (light and dark), 700dp (rail) and 1000dp (drawer), the Account tab, and the no-navigation state.

**Tests written**
| File | Kind | Covers |
|---|---|---|
| `core/designsystem/src/androidTest/.../component/ComponentSemanticsTest.kt` (12) | instrumented | MetricTile merge, null shows dash and "Not available" and no zero, click only when given; card click; ListRow role and 48dp target, non-clickable row merged; chip selection and target; search clear button; confirmation dialog confirm, cancel and busy; date selector description and Apply disabled until both ends picked |
| `core/designsystem/src/androidTest/.../state/StateSemanticsTest.kt` (10) | instrumented | live regions; retry runs once, absent when not offered, disabled while retrying; empty state has no retry; offline banner keeps content and retry rules |
| `app/src/androidTest/.../navigation/OkassShellAccessibilityTest.kt` (5) | instrumented | bottom bar, rail and drawer: destinations named, selected state, 48dp targets, tab role, top bar title, icons carry no extra description |
| `OkassThemeTest` +1 | JVM | text colours used by components (onSurface, onSurfaceVariant, primary, error) on background, surface, card and dialog surfaces, both themes, 4.5:1 |

Build files: `core/designsystem/build.gradle.kts` gains the instrumentation runner and androidTest dependencies from the existing version catalog (no new library, no new version).

**Checks**
| Check | Result |
|---|---|
| ktlint 1.8.0 on all `*.kt` and `*.kts` with the project `.editorconfig` | clean |
| kotlinc 2.4.21 over the changed files, Compose and Android classes unresolved | no syntax errors (all other errors are unresolved-type cascades) |
| Contrast, computed by hand for the component text and surface pairs | all 4.5:1 or better except light `secondary` on `surfaceContainerHighest` (4.44:1); no component draws secondary as text today |
| `git diff --check` | clean |
| `./gradlew qualityCheck`, `testDebug`, `connectedDebugAndroidTest`, `lint` | **NOT RUN** |
| TalkBack on a device, narrow phone and tablet emulators | **NOT RUN** |

**Known risks until a build runs**
- Test APIs were written from memory of the current Compose test library: `v2.createComposeRule`, `assertTouchHeightIsAtLeast`, `SemanticsMatcher.keyNotDefined`. A compile error there is a one-line fix.
- Assertions that depend on Material internals may need adjusting: the tab role on `NavigationBarItem`, the merged-text matches, and finding dialog nodes.
- A failing touch-target assertion would point at a real component fix, not a test fix.

**To finish the Phase 4 gate**: push the branch and let the `OKASS Android` CI run (`build`, `launch`), then run `./gradlew :core:designsystem:connectedDebugAndroidTest :app:connectedDevDebugAndroidTest` on an emulator, then open the app on a phone and a tablet emulator with TalkBack on.

Next: Phase 4 gate review; then Phase 5 only after the gate passes.

## Part 5A — Summary data layer (2026-12-13)

**Status: PARTIAL.** The code and tests are written. Gradle, the JUnit tests and the CI result for them have **not** run here (no Android SDK; see Part 4D). The mapper rules were compiled and run in a scratch harness (26 checks, all passed). The Phase 4 gate is also still open, and Phase 5 was started at the owner's request.

**Task 1 — endpoint, permission, response (confirmed in `coaching-console.ts`, not run against a server)**
- `GET /api/coaching/console/summary?days=N`. The roadmap's `/api/console/summary` is wrong: the router is mounted at `/coaching`.
- `requireAuth`, then `console.view`: the server allows owner and assistant, and this app admits only `owner`.
- `days` is clamped by the server to 7–60 (default 14); the client clamps to the same range so a request is always bounded.
- Response: `{workspace{name,role,planKey}, counts, money, attendance, messages, tests, series[], absences[]}`. Money is whole taka. The server returns `null` for `presentPct`, `averagePct` and per-day `attendancePct` when there is no data.
- Trap found: when no class day has attendance, the server sends `attendance` as `marked:0, present:0, late:0, absent:0`. These zeros mean "nothing recorded", not "nobody came", so the mapper turns that whole block into nulls.
- Date caveat (unchanged from Phase 0): the server uses SQL `current_date` / `now()`, so day and month boundaries follow the database time zone, not necessarily Dhaka. The app does not adjust dates.

**Task 2 — typed DTOs and mapper** (`core/workspace/.../summary/`)
- `ConsoleSummaryDto.kt` wire-shaped DTOs, every field nullable. `ConsoleSummaryParser.kt` reads the JSON tree: a missing field, a quoted number, a fraction or the wrong type becomes null, never 0. No serialization compiler plugin was added (same approach as `/me`).
- `ConsoleSummary.kt` domain model, `ConsoleSummaryMapper.kt` rules: negatives become null; percentages kept only in 0–100 (test averages may exceed 100); no calculation of anything the server did not send; unreadable series points and absence rows are dropped; lists capped at 60 and 20; a missing workspace name or role gives no summary.

**Task 3 — repository, ViewModel, UI state**
- `SummaryRepository` / `HttpSummaryRepository`: reuses `AuthorizedGet` (bearer token, one renewal on 401, no redirects). Results: `Loaded`, `NotOwner`, `NoWorkspace`, `AppNotAllowed`, `Forbidden`, `Unreachable(NETWORK|SERVER)`, `SignedOut`. No workspace id is ever sent. The role is checked after the answer arrives; the server still authorizes.
- `app/.../dashboard/SummaryViewModel.kt` and `SummaryUiState` (`Loading`, `Loaded`, `Unavailable(problem)`), `SummaryProblem.canRetry`. Same life cycle as `WorkspaceViewModel`: one load per session, reload ignored while running, dropped on sign-out, late answers ignored. Held in memory only (it contains student names). `WorkspaceModule` provides the repository.
- Not done on purpose (later parts): the screen (5B), formatting (task 8, 5B), date-range controls (5C), pull-to-refresh and bounded retry (5C), empty-state design (5C), and tests across layers (5D).

**Tests written (not run by Gradle)**
| File | Tests |
|---|---|
| `core/workspace/src/test/.../summary/ConsoleSummaryParserTest.kt` | 9: full read, unknown fields, missing and wrong-typed fields, real zero, bad list entries, non-object bodies |
| `.../ConsoleSummaryMapperTest.kt` | 12: negatives, percentages, no-attendance block, caps, unreadable rows |
| `.../HttpSummaryRepositoryTest.kt` | 14: path and token, `days` clamp (0 to 7, 100000 to 60), roles, 404/403 variants, bad bodies, offline, token renewal, revoked session |
| `app/src/test/.../dashboard/SummaryViewModelTest.kt` | 9: load once, reload guard, every result mapped, null kept as null, sign-out, retry rules |

**Checks**
| Check | Result |
|---|---|
| ktlint 1.8.0, all `*.kt` | clean |
| kotlinc 2.4.21, new and changed files | no syntax errors (the rest are unresolved-type cascades) |
| Mapper rules compiled and executed in a scratch harness | 26/26 passed |
| JUnit tests, Gradle build, lint, CI | **NOT RUN** |
| Against a real server | **NOT RUN**: the shapes come from source, not from a response |

**Known risks**
- The parser needs `kotlinx-serialization-json`, which could not be downloaded here, so the parser and repository tests are unrun. The same pattern is used by `WorkspaceResponses`.
- Every figure is from source reading. Before 5B, call the endpoint once with a real owner token and compare the real body with `summaryBody()` in the test fixtures.

Next: 5B (Dashboard screen), after the Phase 4 gate and this part's tests run green.

## Part 5B — Dashboard screen (2026-12-14)

**Status: PARTIAL.** The screen, formatter, wiring and tests are written. Gradle, JUnit, the Compose tests, CI and a look on a device have **not** happened here (no Android SDK). The formatter's rules were compiled and run in a scratch harness (all checks passed). The results of CI for Parts 4D and 5A were not readable from here (GitHub API rate limit), so those parts are still unproven too.

**What the Home tab now does for a confirmed owner**
- `OkassApp` shows `DashboardRoute` on Home instead of the "business screens arrive later" text. Everyone the server has not confirmed as owner still gets the status screen, so the overview is never requested for them: `summaryViewModel.start()` runs only once `isOwner` is true.
- The paused-workspace and subscription warnings moved into `OwnerNotices` (in `HomeScreen.kt`) and appear above the figures. `ownerOrNull()` was added next to `ownerWorkspaceOrNull()`.
- `DashboardScreen` (`app/.../dashboard/`): `Loading`, `Loaded`, and `Unavailable`. A network or server problem offers "Try again"; a refusal (other role, no workspace, client not allowed, 403) says so and offers nothing to retry; a signed-out session draws nothing (the session state moves the app to sign-in).

**Figures shown, and only what the server returned**
| Section | Tiles |
|---|---|
| People | Students, Active batches, New students this month (drawn only when sent) |
| Money | Outstanding dues (with "N unpaid invoices"), Overdue invoices, Collected this month, Payments awaiting verification (with "৳X claimed") |
| Attendance | Present % for the latest class day with "N marked", then Present, Late, Absent. When nothing is recorded: one tile that says "No attendance recorded yet", never a row of zeros |
| Tests | Tests this month, Average score. Whole section skipped when neither was sent |
| Messages | Queued, Failed, Sent in last 7 days, Skipped. Whole section skipped when none was sent |

- A figure the server did not send shows "—" and is spoken as "Not available". A real 0 from the server is shown as 0. Trend and absence lists are not drawn (not in 5B's list); they stay in the data layer for later.
- Layout: two tiles per row (three for Present/Late/Absent), equal height, content centred at most 840dp wide, scrolls, headings marked for screen readers.

**Task 8 — formatting** (`DashboardFormat.kt`, pure Kotlin)
- Bangladeshi digit grouping that does not depend on the phone's locale: 1,00,000 and 12,05,000. Money is whole taka with the Bengali rupee sign, written ৳48,500 and spoken "48,500 taka" (new optional `valueDescription` on `MetricTile`, because the sign is not reliably read out). Percentages are whole numbers.
- No date is formatted yet: the summary response contains no date to show (attendance is for "the latest class day" and the server does not say which). A date formatter will be added with the first screen that has a date, 5C or later.

**Tests written (not run by Gradle)**
| File | Tests |
|---|---|
| `app/src/test/.../dashboard/DashboardFormatTest.kt` | 6 JVM: grouping from 0 to Long.MAX/MIN, null stays null, zero stays zero, taka sign and spoken form |
| `app/src/test/.../home/OwnerGuardTest.kt` | +1, existing test extended for `ownerOrNull` |
| `app/src/androidTest/.../dashboard/DashboardScreenTest.kt` | 14 Compose: live values and lakh grouping, singular/plural invoices, spoken taka, dashes and "Not available", real zero, no-attendance wording, omitted sections, partial section, headings, notices slot, loading, network/server retry, refusal without retry, signed-out |
| `core/designsystem/src/androidTest/.../ComponentSemanticsTest.kt` | +1 for `valueDescription` |
| Previews | `DashboardPreviews.kt`: full (phone, dark, tablet), sparse, loading, offline, not allowed. Sample figures are preview-only |

**Checks**
| Check | Result |
|---|---|
| ktlint 1.8.0 with the project `.editorconfig` | clean |
| kotlinc 2.4.21 over changed files | no syntax errors (the rest are unresolved-type cascades) |
| `DashboardFormat` compiled and executed in a harness | 13 grouping cases plus null/zero/sign checks passed |
| Every `R.string` / `R.plurals` used exists in `strings.xml` | yes; no unused dashboard strings |
| `git diff --check` | clean |
| Gradle build, JUnit, Compose tests, lint, CI | **NOT RUN** |
| On a phone and a tablet, with TalkBack, with a real owner account | **NOT RUN** |

**Known risks**
- Everything shown is based on the response shape read from source (Part 5A). The first run against a real server may show a field that is shaped differently.
- Layout cannot be judged without a device: three tiles in a row at 360dp, the long label "Payments awaiting verification" in a half-width tile, and font support for the ৳ sign on older devices are the three things to look at first.
- The workspace "Check again" button no longer shows for owners (the Home tab is the dashboard); a workspace re-check happens on the next sign-in. Retry for the overview itself exists.

Next: 5C (date range, refresh, states): only after 4D, 5A and 5B pass in CI and on a device.

## Part 5C — Period, refresh and states (2026-12-14)

**Status: PARTIAL.** Code and tests are written. Gradle, the Compose tests, lint, CI and a look on a device have **not** happened here (no Android SDK). The pure logic (view model, trend maths, ranges, dates) was compiled and run in a scratch harness: 33 JVM tests pass. The CI result for Parts 4D to 5B is still unread, so those parts are unproven too.

**What the Home tab adds for a confirmed owner**
- **Period.** A "Trend" section with 7, 14, 30 and 60 day chips (the server accepts 7 to 60, so no other value can be chosen). The server uses `days` only for the daily series, so the period changes the trend and nothing else. Choosing a period asks the server; a newer choice replaces one still running, so only the last choice is answered.
- **Trend charts.** Collected per day and attendance per day, drawn as bars with the Canvas (no chart library). A day the server sent no figure for gets a thin tick, never a zero-height bar. Nothing is added up or averaged: the only derived figure is the highest day, which is picked, not calculated. Each chart is read by a screen reader as one sentence (title, date span, highest day). Dates are written "5 Dec" without the phone's locale.
- **Pull to refresh.** Pulling asks again for the period on screen. The earlier figures stay visible while it runs.
- **Failed refresh.** The earlier figures stay, with a banner ("Could not refresh... Showing the earlier figures") and a Try again button. A failed period change goes back to the period that is still on screen, so the chips never disagree with the figures.
- **Access lost.** If the refresh answer is "not allowed" or the session ended, the earlier figures are dropped, not kept.
- **Retry is bounded.** There is no automatic retry anywhere. Only the owner's own tap or pull sends a request, one at a time (a second tap or pull while one runs is ignored; the button reads "Trying again…" and is disabled). Reason: the API is on a free instance that has been restarting under memory pressure, and a loop of automatic retries would add load to it.
- **Empty states.** Nothing to chart in the period: one "No trend yet" message instead of flat charts. Only one metric missing: a plain note for it ("No payments were collected in this period.") and the other is drawn. A period with only zero collections counts as no collections; attendance of 0% counts as a figure (a class was held and nobody came).

**Tests**
| File | Tests |
|---|---|
| `app/src/test/.../dashboard/SummaryViewModelTest.kt` | 9 new: refresh keeps figures, ignores a second pull, failed refresh keeps figures with a notice, lost access drops them, period sent and reused by refresh, same period sends nothing, failed change reverts, latest choice wins, sign-out resets. 1 changed (below) |
| `.../TrendMathTest.kt` | 7: scaling, fixed 100% maximum, capping, gaps, ties, no data |
| `.../DashboardRangeTest.kt` | 2: every option is inside 7 to 60, default is the server default |
| `.../DashboardFormatTest.kt` | +1: dates without the locale |
| `app/src/androidTest/.../DashboardScreenTest.kt` | +7 Compose: chips and selection, no chips without a handler, chart sentence, empty period, one metric missing, failed refresh with retry, controls disabled while refreshing. **Not run** |
| Previews | trend (light, dark), no data, refresh failed. Sample figures are preview-only |

**Bug found in an earlier test.** `signOutDropsTheFiguresAndALateAnswer` (Part 5A) failed when run: its second half signed out a session that was already signed out, so nothing changed and nothing was reset. The code was right and the test was wrong. The test now signs in again before checking that a late answer is discarded. It had never run before because Gradle is unavailable here.

**Checks**
| Check | Result |
|---|---|
| `SummaryViewModelTest` (18), `TrendMathTest` (7), `DashboardRangeTest` (2), `DashboardFormatTest` (6), Kotlin 2.0.21 with stand-ins for Compose state, ViewModel, Hilt and javax.inject | 33 pass |
| Every `R.string` / `R.plurals` used exists; no unused dashboard string | yes |
| Lines over 140 characters; `git diff --check` | none; clean |
| Kotlin syntax scan of the screen, previews, route and Compose tests | no syntax errors (the rest are unresolved-type cascades) |
| ktlint | **NOT RUN** (tool not available here; imports and line length checked by hand) |
| Gradle build, JUnit via Gradle, Compose tests, lint, CI, device with TalkBack | **NOT RUN** |

**Known risks**
- `PullToRefreshBox` and `FilterChip` are used from the Material 3 version the BOM selects; if that version differs from what was read, the build will say so first.
- Chart bar width, the chip row at 360dp (it scrolls sideways if too narrow) and contrast of the tick colour are to be judged on a device.
- Trend order is the order the server sends (oldest first, as in the SQL). If the server ever changes it, the date caption would be wrong.
- Day boundaries follow the database time zone (unchanged from Part 5A).

Next: Part 5D (tests across layers), after the CI result for the Android parts is read.

## Part 5D — Tests across layers (2026-12-14)

**Status: PARTIAL.** One new layered test file is written, and the Phase 5 data-layer tests that had never run were run for the first time in a scratch harness. Gradle, the Compose tests, lint, CI and a device are still **not** run (no Android SDK), and the CI result for the Android parts has still not been read, so Phase 5 is **not** proven.

**What "across layers" means here.** `SummaryPipelineTest` (`app/src/test/.../dashboard/`, 9 tests) takes server JSON through the real `HttpSummaryRepository` (parser, mapper, role check) and the real `SummaryViewModel` to the text the screen shows (`DashboardFormat`, `TrendMath`). Only the network is replaced. The JSON has the shape of the response built in `coaching-console.ts`.
| Test | What it proves |
|---|---|
| busy workspace | figures reach the screen in Bangladeshi grouping (৳2,48,500; ৳12,05,000), spoken form, percentages, absence rows, the trend keeps only the days sent and the highest day is picked |
| new workspace | what the server really sends for an empty workspace (counts and sums 0, percentages null, attendance block of zeros): counts and money stay 0, the attendance block and the average become "not available", two zero-collection days give no chart |
| quoted / fractional numbers | `"142"` and `248500.5` are not figures; neighbours are untouched |
| role | a 200 answer for another role never opens the overview |
| refusals and failures (7 cases) | 403 with and without `CLIENT_NOT_ALLOWED`, 404 with `needsSetup`, 404 without, 500, an HTML 200, a JSON array: each gives its own state; only network and server problems can retry |
| wire | each of the four periods goes out as `?days=7|14|30|60` with the session's token and with no workspace id |
| refresh | a failed refresh keeps the figures and shows the notice; the next success clears it |
| lost access | a 403 on refresh drops the figures (and with them the student names) |
| sign-out | figures and period are dropped, and a request still running is ignored |

**Server cross-check (by reading `coaching-console.ts`, not by calling it).** Every key the parser reads is sent by the handler: `workspace{name,role,planKey}`, `counts`, `money`, `attendance{...presentPct}`, `messages`, `tests{thisMonth,averagePct}`, `series[{day,collected,attendancePct}]`, `absences[{id,name,nickname,absences,marked}]`. Facts confirmed in the SQL: `collected` is `coalesce(..., 0)`, so a day with no payments is a real 0 (this is why a zero-only period is treated as "no payments"); `attendancePct` is null on a day with no class; `presentPct` counts present plus late; `day` is ISO `YYYY-MM-DD`. Two things worth knowing: the absence list covers the last 30 days and at most 6 students whatever `days` is, and `averagePct` can exceed 100.

**First run of earlier tests.** The Part 3C and 5A tests for the parser, mapper and repositories (50 in `core/workspace`) had never run. They were compiled with a small stand-in for the part of `kotlinx.serialization.json` the app uses and all pass. The stand-in is written to follow the library's rules (a quoted number has `isString`, `longOrNull` is null for fractions and for null), but it is not the library, so this is evidence, not proof; Gradle must still run them.

**Checks**
| Check | Result |
|---|---|
| `core/workspace` tests (all four test classes in the module) with the JSON stand-in | 50 pass |
| `SummaryPipelineTest` with the same stand-in | 9 pass |
| Earlier Phase 5 app tests (`SummaryViewModelTest`, `TrendMathTest`, `DashboardRangeTest`, `DashboardFormatTest`) | 33 pass (Part 5C) |
| Lines over 140 characters; `git diff --check` | none; clean |
| ktlint, Gradle, Compose tests, lint, CI, device | **NOT RUN** |

**Known gaps (not done here)**
- No test calls a real server. Before relying on any figure, call the endpoint once with a real owner token and compare the body with these fixtures.
- Compose tests (`DashboardScreenTest`, 21 now) cover the screen with fixed states; none drives the real view model, because that needs Hilt on a device.
- The room for a layer test that includes the real kotlinx parser exists only in Gradle.

Next: read the CI result for the Android parts (4B to 5D), run the app on an emulator for the Phase 4 and 5 gates, then Phase 6 if the owner starts it.

## Fix to Part 4D — missing import in a Compose test (2026-12-15)

`ComponentSemanticsTest` (`core/designsystem/src/androidTest/.../component/`) called `node.config.getOrNull(SemanticsProperties.ContentDescription)` without `import androidx.compose.ui.semantics.getOrNull`. `getOrNull` is an extension function on `SemanticsConfiguration`, so the androidTest sources did not compile and no test APK could be built. The import is added (after `SemanticsProperties`, in ktlint's order). Every other Kotlin test file was scanned for the same kind of gap (compose-test functions, JUnit asserts, `mutableStateOf`, `dp`, `SemanticsMatcher`); none found. Not compiled with Gradle here, so the androidTest build still needs one real run.

## Part 6A — Student list, search and paging (2026-12-15)

**Status: PARTIAL.** Code and tests are written. The data layer and the view model were compiled with kotlinc and their 31 JUnit tests run in a scratch harness (stand-ins for `kotlinx.serialization.json`, Compose state, ViewModel, JUnit; the same approach as Part 5D). Gradle, the Compose screen, the Compose tests, ktlint, lint, CI and a device are **NOT RUN** (no Android SDK here).

**What the server offers (read from `coaching-students.ts`, not called).** `GET /api/coaching/students` takes `search` (trimmed, 80 characters; matches name, nickname or a guardian phone), `batchId`, `enrolled=active|any` (default `active`), `limit` (1 to 100, default 50) and `offset`. It answers `{total, limit, offset, students[]}`, sorted by lower-case name then id, so offset paging is stable. The search parameter is `search`, **not** `q` (`q` belongs to the payments history).

| Piece | Where | What it does |
|---|---|---|
| Domain and repository interface | `core/workspace/.../students/StudentList.kt` | `StudentRow`, `StudentPage` (`hasMore`, `nextOffset`), `StudentQuery`, `StudentListResult` |
| Parser, mapper | `StudentListParser.kt`, `StudentListMapper.kt`, `StudentListDto.kt` | Wrong types become null, never 0. A row without id or name is left out but still counted for paging. No `total` means the whole answer is refused |
| `HttpStudentRepository` | same package | Builds the query with every value bounded (limit 1 to 100, offset at least 0, search at most 80 characters, UTF-8 encoded, no half surrogate pair, `batchId` only if positive). 401 handling is the shared `AuthorizedGet` |
| `StudentListViewModel` | `app/.../students/` | First page, "Show more", search on the keyboard's search key (not per keystroke), filter, a cap of 300 rows in memory, one entry per student across page edges, stale answers ignored, everything dropped on sign-out |
| `StudentListScreen`, route, previews | `app/.../students/` | Search box, "Enrolled / All students" chips, rows, footer ("Showing 30 of 120" with Show more, or "N students"), loading, empty, no match, error, load-more failure |
| Navigation | `TopDestination.STUDENTS`, `ic_nav_students.xml`, `OkassApp`, `MainActivity`, `WorkspaceModule` | A Students tab between Home and Account, started only after the server confirmed the owner |

**Decisions**
- **Bounded:** 30 rows per request, and loading stops at 300 rows with "Search to narrow the list". Nothing loads by itself; the owner taps Show more.
- **Filter:** only `enrolled` (Enrolled / All students). `batchId` is supported and tested in the repository but has no control yet, because the batch list arrives in a later phase.
- **No guardian phone:** the list response carries `guardianPhone`. It is not parsed, so it is never held, shown or logged. Part 6C decides masking. Typing a phone number in the search box still works, because the server matches it.
- **No invented zeros:** dues show only when the server sent a positive amount. A missing or 0 amount shows nothing.
- **Rows are not tappable.** Detail is Part 6B.

**Tests**
| Test | Count | Run |
|---|---|---|
| `HttpStudentRepositoryTest` (query shape, encoding, bounds, paging counts, null figures, refusals, 401 renewal, sign-out, no phone kept) | 15 | pass in the scratch harness |
| `StudentListViewModelTest` (paging, cap, dedupe, search, filter, stale answers, retry, load-more failure, sign-out) | 16 | pass in the scratch harness |
| `ShellLayoutTest` (+ students route) | 1 changed | not run |
| `StudentListScreenTest` (Compose) | 17 | **NOT RUN** |
| `OkassShellAccessibilityTest` (+ Students tab) | 2 lines | **NOT RUN** |

Mutation check: removing the stale-answer guard, the de-duplication, or the rule that `received` counts unreadable rows each makes at least one test fail.

**Checks**
| Check | Result |
|---|---|
| Every `R.string`, `R.plurals`, `R.drawable` used exists; no unused students string | yes |
| Kotlin lines over 140 characters | none in the new Kotlin |
| ktlint, Gradle, Compose tests, lint, CI, device with TalkBack | **NOT RUN** |

**Known risks**
- `Modifier.clearAndSetSemantics` on the dues column replaces the two visible lines by one spoken sentence; judge with TalkBack.
- "Values match the web search" (the Part 6A gate) needs one real call with an owner token compared with the web console. Not done here.
- Day boundaries and due amounts come from the server as sent.

Next: Part 6B (student detail and profile), after the CI result for 4D to 6A is read.

## Part 6B-1 — Student detail data layer (2026-12-15)

**Status: PARTIAL** until GitHub Actions is green. 6B-1 is the first piece of 6B in the owner's split roadmap: data only, no ViewModel, screen or DI binding (6B-2 adds those).

**Route (read from `coaching-ops.ts`, not called):** `GET /api/coaching/students/:id/full` (`students.view`). `days` is left at the server default, 120.

**Added** in `core/workspace/.../students/`: `StudentDetail.kt` (domain, result, repository interface), `StudentDetailDto.kt`, `StudentDetailParser.kt`, `StudentDetailMapper.kt`, `HttpStudentDetailRepository.kt`, and `HttpStudentDetailRepositoryTest.kt` (16 tests).

**Server shapes that matter**
- `tests[].marks` is a `numeric` column and arrives as a string.
- `metrics` percentages are decimals, null when there is nothing to measure.
- `payment.paidBdt` is always 0 on this route (no payments are passed to `quickView`), so it is not read.
- `payment.dueBdt` is computed from the newest 50 invoices only. The list's `dueBdt` is computed over all of them, so the two can differ. 6B-4 should not present them as the same figure.
- `student` and `guardians` are raw database rows. Guardian phones are not parsed (Part 6C).

**Behaviour:** a missing section is null and an empty one is an empty list; no figure defaults to 0; an answer for a different student id is refused; only the route's own "Student not found" 404 becomes `NotFound`.

**Checks**
| Check | Result |
|---|---|
| Workspace module and its tests, compiled with Gradle's bundled Kotlin 2.0.21, kotlinx.serialization 1.6.2 and JUnit 4.13.2 (the project pins Kotlin 2.4.21 and serialization 1.13.0) | 81 tests pass |
| Mutation checks: id check removed, empty days kept, string marks ignored, zero default | each makes a test fail |
| ktlint 1.8.0 on the new files | clean |
| Gradle build, Android lint, CI | **NOT RUN** (no Android SDK; Google Maven blocked) |

Next: read the CI result, then Part 6B-2 (student detail ViewModel).

## Part 6B-2 — Student detail ViewModel (2026-12-15)

**Status: PARTIAL** until GitHub Actions is green.

**Added:** `app/.../students/StudentDetailViewModel.kt` (states Loading, Loaded, Unavailable; problems NETWORK, SERVER, NOT_FOUND, NOT_ALLOWED, SIGNED_OUT), the `StudentDetailRepository` binding in `WorkspaceModule`, and `StudentDetailViewModelTest` (10 tests). No screen or navigation yet.

**For 6B-3:** call `open(id)` when the screen appears and `close()` when it is left for good (not on recreation). The student is held until then.

**Checks**
| Check | Result |
|---|---|
| ViewModel tests (detail 10, list 16), compiled with Gradle's bundled Kotlin 2.0.21 and small stand-ins for Compose state, ViewModel and the Hilt/inject annotations | 26 pass |
| Mutation checks: stale-answer guard, open de-duplication, sign-out drop, retry condition | each makes a test fail |
| ktlint 1.8.0 on the changed Kotlin files | clean |
| Gradle, Hilt graph, Android lint | **NOT RUN** here |

Next: read the CI result, then Part 6B-3 (detail screen, profile section).

## Part 6B-3 — Student detail screen, profile and batches (2026-12-15)

**Status: PARTIAL** until GitHub Actions is green and "back keeps search and scroll" is seen on a device.

**CI for 6B-1** (`cdb3b48`): `build` passed (format, lint, unit tests, APKs). `launch` failed while resolving the Compose Gradle plugin, before any test ran.

**Added:** `StudentDetailScreen`, `StudentDetailRoute`, previews, the `students/{studentId}` destination, tappable list rows, strings, `StudentDetailScreenTest` (4 Compose tests) and one row-tap test.

**Behaviour**
- The bottom bar, rail or drawer is hidden on the detail, which is a sub-screen. System Back and a "Back to students" button return to the list.
- The student is forgotten (`close()`) when the destination is disposed and the current route is no longer the detail, so recreating the activity keeps it.
- Search text and results live in the list view model and the list's scroll position is saved by the navigation back stack. This is by design and **not yet seen on a device**.
- Missing values show a dash, spoken as "Not available". Attendance, tests and money are 6B-4; guardians are 6C.

**Checks**
| Check | Result |
|---|---|
| ktlint 1.8.0 on changed Kotlin files | clean |
| Student view model tests (stand-in harness) | 26 pass |
| Compose code, Compose tests, Gradle, Android lint, device | **NOT RUN** here (no Android SDK) |

Next: read the CI result, then Part 6B-4 (academic and money sections).

## Part 6B-4 — Student detail, academic and money sections (2026-12-15)

**Status: COMPLETE** (code, unit tests and the OKASS Android CI run, including the emulator tests, are green; not looked at on a device).

**Route:** unchanged, `GET /api/coaching/students/:id/full`. The data layer from 6B-1 already parsed every field used here, so no DTO, parser, mapper or repository changed.

**Added**
- `StudentDetailSections.kt`: Attendance, Tests, and Fees and payments sections (read-only).
- `StudentDetailFormat.kt`: pure helpers for dates, marks, percentages and the recent-days window.
- `StudentDetailScreen.kt`: the three sections are added after Batches; `SectionTitle` and `Field` became `internal`; `Field` takes an optional spoken value (amounts are read as "48,500 taka").
- 48 strings, previews filled with sample data, `StudentDetailFormatTest` (12 tests) and 9 new Compose tests in `StudentDetailScreenTest`.

**Behaviour**
- **Attendance:** the server's counts and absence rate, and the days with a marked session, newest first. The first 14 are shown, with "Show all N days" and "Show recent days only". The 120-day window and the list's size are the server's.
- **Tests:** test performance, then each test with its date and "marks / maximum". An unmarked paper (null) is a dash, never 0.
- **Money:** the amount due and its state, every invoice (amount, status, due date; paid date on a paid invoice) and every payment (method, amount, status, invoice period, dates). A line under the amount due says it counts the newest 50 invoices only, so it is not presented as the figure in the students list (the 6B-1 finding).
- A null section is a dash with "Not available" for a screen reader; an empty list says "No … recorded", which is not the same thing.
- Dates: a plain date or an ISO timestamp is written "2 Jan 2026". A timestamp is read in Asia/Dhaka (the server's zone), not the phone's. Text that is neither is shown as sent.
- Status words are mapped only for the server's known values (invoice pending/claimed/paid/rejected/void; payment claimed/verified/rejected; dues due/none/paid, where the route never sends "paid"). Any other value is shown as the server sent it.
- Nothing is computed from other fields: no totals, no balance, no percentage.
- No mutation, no navigation, no network call added. Guardians stay with 6C; syllabus **progress** (`progress` in the response, parsed in 6B-1) is not shown, because it is not in this part's "done when" line. It is open for a later part if wanted.

**Checks**
| Check | Result |
|---|---|
| `StudentDetailFormat` plus `StudentDetailFormatTest`, compiled with Kotlin 2.0.21 (the project pins 2.4.21) and a stand-in for JUnit | 12 tests pass |
| Mutation checks: timestamp read in UTC, missing marks as 0, days not newest-first, rounding down | each makes a test fail (rounding needed two added cases) |
| `StudentDetailSections.kt` type-checked against stand-ins for the Compose APIs (not the real library) | compiles |
| ktlint 1.8.0 on all `students/` Kotlin in `app` (main, test, androidTest) | clean |
| Gradle build, Android lint, Compose tests | not run locally (no Android SDK; Google Maven is not reachable); run by CI, see below |
| Device or emulator, by eye | **NOT DONE** |

**CI** (workflow "OKASS Android", branch `feat/okass-android-phase-02-foundation`, PR #86)
- `c8bf18b` (the part): `build` success; `launch` failed on one test, `showAllRevealsEveryDayAndCanBeUndone`. The screen was right; the test clicked a button that was scrolled off screen, because a click does not scroll to its target. The other 8 new Compose tests passed.
- `a832231` (test fix: scroll to the button first): run 49413975603, `build` success, `launch` success.
- "AYZEN CI" (module validation scripts) and "AYZEN Security" (dependency audit) failed on both commits. They also fail on `main` at `05415ff`, and this part changed only `okass-android/` and this file, so they are not caused by it. Not investigated further.

**Not verified:** how the screen looks and scrolls on a device or emulator by eye, and TalkBack reading.

Next: Part 6C-1 (guardian list data).

## Part 6C-1 — Guardian list data (2026-12-15)

**Status: COMPLETE** (data layer only, no screen: that is 6C-2). The OKASS Android CI run is green; nothing here is visible on a device yet.

**Route:** `GET /api/coaching/guardians` (permission `guardian.view`), read from `coaching-ops.ts:589`. No query, no paging, no search: the server sends everything for the workspace in one answer.

**Added** (`core/workspace`, package `guardians`)
- `PhoneMask`: keeps at most half of the digits and never more than six (the first ones and the last ones), hides the rest with a bullet, drops spaces and dashes, keeps a leading `+`. No digits in the text means null, so other text in the phone column is not passed on.
- `GuardianDirectoryParser`: reads the body and masks each `phone` on the spot. The DTOs only have `maskedPhone`, so no object in the app holds a full number, not even in `toString()`.
- `GuardianDirectoryMapper`: leaves out a row with no `linkId` and a repeat of an id already seen; a row with other fields missing is kept. An absent `guardians` list is refused; an empty one is a real answer.
- `HttpGuardianDirectoryRepository` / `GuardianDirectoryRepository` / `GuardianDirectoryResult` (Loaded, NoWorkspace, AppNotAllowed, Forbidden, Unreachable, SignedOut): the same shape as the student detail repository. The only thing sent is the path and the bearer token.
- Models: `GuardianDirectory`, `GuardianSummary` (identified by `linkId`), `GuardianChild`, `GuardianBatch`, `StudentWithoutGuardian`, `GuardianTotals`.
- Not wired into the app container yet: nothing uses it until 6C-2.

**Bounds and findings**
- The list is cut at `GuardianDirectory.MAX_GUARDIANS` (500) and `truncated` says so. `totals.guardians` is still the server's real count, so a screen can say "Showing 500 of N".
- **The server cuts `withoutGuardian` at 50 without saying so**: `totals.withoutGuardian` is the length of that cut list, not a true count. `withoutGuardianMayBeMore` is true when exactly 50 arrive. A screen must not present that figure as a total.
- **`dueBdt` here is not the student detail's figure.** The list sums all of a child's unpaid, non-void invoices; the student detail counts only the newest 50. Both are the server's own numbers and neither is recomputed.
- **The transport reads a whole response with no size limit** (`HttpApiTransport`, `readBytes()`). With an unpaged list that is a memory risk for a very large workspace. Not changed here: Phase 5's API client is meant to replace that class. Raise it there.
- Nothing is cached, written to a file or logged in `guardians/`; a search of the package for logging, printing and file use finds nothing.
- Guardian detail (6C-3) must use `linkId`: the by-phone route puts a phone number in the address and is for the web only (finding F4).

**Checks**
| Check | Result |
|---|---|
| 32 new unit tests (`PhoneMaskTest` 9, `GuardianDirectoryParserTest` 6, `HttpGuardianDirectoryRepositoryTest` 17) run locally, with the real `SessionManager` and a small stand-in for kotlinx JSON and JUnit | all pass |
| 8 mutation checks (phone not masked, mask shows every digit, no cap, no duplicate-id guard, unlinked-limit flag off, numbers read from strings, 403 always "app not allowed", missing list read as empty) | each makes at least one test fail |
| ktlint 1.8.0 on the new files | clean |
| CI "OKASS Android" on `95770b0`: `build` (format, lint, unit tests with the real libraries, APKs) and `launch` (emulator tests) | both success |
| "AYZEN CI" and "AYZEN Security" on `95770b0` | failed, as on `main` (`05415ff`) and on the earlier parts; unrelated, not investigated |
| Live call against a real server, device | **NOT DONE** |

**Not verified:** the response of a real server (the parser is checked against the shape in the route source, not against a live answer), and anything on a device.

Next: Part 6C-2 (guardian list screen and ViewModel), which must show only `maskedPhone`, bound its rendering, and open detail by `linkId`.

## Part 6C-2 — Guardian list screen (2026-12-15)

**Status: COMPLETE** (CI "OKASS Android" on `a4c76e3`: `build` and `launch` both success; the first push, `80af345`, failed on one wrong import and was fixed). Not done: a look on a phone or emulator by a person, and a call against a live server.

**Added (app module, `guardians/`)**: `GuardianListViewModel` (loads once per session, bounded, dropped on sign-out, late answers ignored), `GuardianListScreen` (loading, empty, error, list, "Showing N of M", students without a guardian), `GuardianListRoute`, previews (light, dark, offline, sample text only).
- A **Guardians tab** (between Students and Account) with its own icon, wired for owners only; the list is requested only after the server has said "owner".
- Only `maskedPhone` is ever shown; the app holds no full number. Children are named up to 3 per row, then counted. "WhatsApp off" shows only when the server sent `false`. A missing name shows "Unnamed guardian"; a missing due shows nothing.
- **Rows are not tappable yet.** `onOpenGuardian(linkId)` exists but the route passes none, because the detail screen is Part 6C-3 and routes exist only for finished screens.
- Reuses `StudentsProblem` for failures. No cache, file or log in the package.

**Tests**: `GuardianListViewModelTest` (6), `GuardianListScreenTest` (4, emulator), tab route added to `ShellLayoutTest`.

Next: Part 6C-3 (guardian detail by `linkId`, never by phone).

## Part 6C-3 — Guardian detail by link id (2026-12-15)

**Status: PARTIAL until CI is green on this commit.**

**Added**: `core/workspace/guardians`: `GuardianDetail` models, `GuardianDetailParser`, `HttpGuardianDetailRepository` (path `/api/coaching/guardians/link/{linkId}`, the id is the only thing in the address). App: `GuardianDetailViewModel`, `GuardianDetailScreen`, `GuardianDetailRoute`, route `guardians/{linkId}`; a row on the Guardians tab opens it, a child opens the existing student screen by student id.
- The phone is masked when the body is read. A page whose `guardian.links` does not contain the requested id is refused (one guardian is never shown under another's id).
- **`absenceRatePct` is not read.** The server sends 0 for both "never absent" and "no attendance yet", so showing it would invent a figure. `testPct` is shown only when sent.
- Payments are the server's 10 latest non-rejected ones; the screen says "Latest payments (N)". Dates are calendar days.
- The page and its ViewModel state are dropped on leaving the screen and on sign-out; nothing is cached or logged.

**Tests**: `HttpGuardianDetailRepositoryTest` (7), `GuardianDetailViewModelTest` (5), `GuardianDetailScreenTest` (3, emulator).

Next: Part 6D-1 (review student create/edit routes and permissions, report only).

## Part 6D-1 — Student create/edit route review and decision (2026-12-15)

**Status: COMPLETE.** Report only: no Android, server or contract file changed; no UI. Source read: `artifacts/api-server/src/routes/coaching-students.ts` (routes below), `lib/coaching-enroll.ts`, `lib/coaching-access.ts`, `lib/coaching-client-policy.ts`, `packages/coaching-core/src/student.mjs` and `roles.mjs`. Nothing was called on a server.

### Routes

| Route | Permission | Body | Success | Errors the server sends |
|---|---|---|---|---|
| `POST /api/coaching/students` (l.144) | `students.enroll` (owner and assistant) | profile fields, `guardianPhone`, `guardianName`, `guardianRelation`, `batchId`, `feeOverride?` | 201 `{student, enrollmentId}` | 400 `errors{field}`; 402 `SUBSCRIPTION_LAPSED`; 403 `FORBIDDEN` (a fee override needs `batches.manage`, owner only); 404 `BATCH_NOT_FOUND`; 409 `PLAN_LIMIT_REACHED`, `DUPLICATE_STUDENT` (with `studentId`), `ALREADY_ENROLLED`, `BATCH_FULL`, `BATCH_ARCHIVED` |
| `PATCH /api/coaching/students/:id` (l.235) | `students.enroll` | the **full** form, including `guardianPhone` | 200 `{student}` | 400 `errors{field}`; 404 |
| `POST /api/coaching/students/:id/enrollments` (l.270) | `students.enroll` | `batchId`, `feeOverride?` | 201 `{enrollmentId}` | as create; 404 |
| `PATCH /api/coaching/enrollments/:id` (l.299) | `batches.manage` (owner only) | `feeOverride?` and/or `status:"dropped"` | 200 | 400, 404 |

All four go through `requireAuth` and `requireCoachingPermission` (workspace taken from the signed-in user, every query scoped by it), run in a transaction where they write more than one row, and write an audit entry (`student.created`, `student.updated`, `enrollment.created`, `enrollment.updated`). None of them is in `docs/contracts/okass-android-api.v1.json`, which lists reads only. Validation lives in `@ayzen/coaching-core` (`validateStudentInput`: name required up to 120, optional fields trimmed, Bangladesh mobile number normalised to `+8801XXXXXXXXX`, relation father/mother/other).

### Findings that decide it

1. **Edit needs a phone number the app does not hold.** `PATCH` is a full replace: it requires `guardianPhone`, and any optional field left out is written as null. The app's student detail (6B) and guardian screens (6C) deliberately never parse or keep the full phone (finding F4), so an edit form would have to either refetch and hold the phone, or send an old one. Sending less would blank the fields.
2. **A changed phone resets the guardian's WhatsApp consent** (`whatsappOptIn=false`). That is a consent change with a message consequence, not a typo fix.
3. **Create needs a batch the owner picks.** The app has no batch data until Part 7A, and the server then enrols and counts against the plan.
4. **Create has money and plan consequences.** Past the plan's student limit the server still admits the student and bills the overflow as extra; a lapsed subscription stops admission (402). A custom fee is owner-only. These belong with the subscription screens (Phase 11), which do not exist yet.
5. **No idempotency key.** A second tap is only caught by the server's same-name-and-phone duplicate check (409), not by a key.
6. Assistant accounts can call create and edit (`students.enroll`), but this app is owner-only, so that does not change the picture.

### Decision

**SKIP** both create and edit for the first release. Ship nothing for them in 6D-2. Reasons: findings 1 and 2 conflict with the app's PII rules, and 3 and 4 depend on batch and subscription screens that come later. The roadmap rule is that a feature is not shipped just to close a part; a recorded skip completes the decision part.

To reopen later (not in scope now): a server change to accept a partial `PATCH` without the phone, or an Android edit that does not touch the guardian; batch picker (7A) and plan/limit messaging (Phase 11) first; a duplicate-submit guard that follows the money-action rules.

### Checks

| Check | Result |
|---|---|
| Routes, permissions and errors read from source | Done (above) |
| Existing server tests for these four routes | Not run. `coaching-route-gates.test.ts` only checks that `students.enroll` is the assistant's mutation set; the audit coverage test lists them. No call was made to any server |
| Gradle, CI, device | Not applicable: no code changed. The CI result for the 6C-3 commit was not read here |

Next: Part 6D-2 is not needed (decision is skip); Part 6D-3 (cross-workspace negative tests, remaining states, Phase 6 gate). V1 to V3 are still open.

## Part 6D-3 — Cross-workspace tests and Phase 6 gate (2026-12-15)

**Status: COMPLETE for this part; the Phase 6 gate is NOT PASSED (see below).** Test and review part: no production code changed. The OKASS Android workflow is green on `bae58ca` (jobs `build`: format check, lint and unit tests; and `launch`: instrumented tests). The first run on `d185d6e` failed only on `spotlessKotlinCheck` (blank lines between `when` branches in the new test); fixed in `bae58ca`.

**Added**: `CrossWorkspacePipelineTest` (5 tests). Real `HttpStudentDetailRepository` and `HttpGuardianDetailRepository` and the real ViewModels, with only the network replaced by a server that owns one workspace (student 7, guardian link 51, sample people) and answers 404 with the server's own JSON error for any other id, as `coaching-ops.ts` does.
- An id of another workspace shows "not found" and nothing of the record shown before (student and guardian).
- A server that answers with the wrong record is never shown under the asked id (student: id check; guardian: link check).
- `CLIENT_NOT_ALLOWED` shows "not allowed", is not retryable, and is asked once.
- Only ids are sent: no phone number, no workspace, no query string.

### Phase 6 gate

| Gate line | Result |
|---|---|
| Search/filter results match the web console | **NOT VERIFIED.** Needs a real owner account and workspace (V3). |
| Detail views use server-owned data | Met in code: only the id is sent, the server picks the workspace, a record under another id is refused (tests above and in 6B-1, 6C-3). |
| No guardian/student PII is logged | Source scan of `app/src/main` and `core/*/src/main`: no `Log.`, `println`, `Timber`, `Logger` or `printStackTrace`. Guardian models hold `maskedPhone` only; no address contains a phone. Not a runtime log check. |
| Unsupported fields/actions are not fabricated | Met: `absenceRatePct` is not read (server sends 0 for "none yet"), null shows a dash, syllabus progress is not shown. |
| Any mutation has validation, confirmation, server errors | Nothing shipped: create/edit student were skipped (6D-1). |

**Gate verdict: NOT PASSED.** Blockers: (1) V3 web comparison; (2) nothing has been seen on a real device or against a real server (V2). The Android CI workflow is green on `bae58ca`; the separate AYZEN CI and Security workflows are red on this branch and were not examined here.

**Checks**: `CrossWorkspacePipelineTest` 5/5 pass in a scratch harness with a JSON stand-in (not Gradle). With the id check removed from a throwaway copy of `HttpStudentDetailRepository`, the wrong-record test fails, so it does bite. Not run: Gradle, ktlint, lint, emulator.

Next: V1 (CI result), then V2 and V3. Phase 7 should not start until the Phase 6 gate passes or the owner accepts the blockers.

## Part V1 — CI result for the PR #86 head (2026-12-15)

**Status: COMPLETE.** The OKASS Android workflow (run 49527690813) is green on `f3e237b`: job `build` (spotless format check, lint, unit tests) and job `launch` (test APKs and instrumented tests on an emulator). This covers Parts 4A to 6D-3, which are all on this branch.

- No Android code was changed in V1. Failures seen on the way: `d185d6e` failed `spotlessKotlinCheck` (fixed in `bae58ca`, 6D-3); the run on `f3e237b` failed once in `Build the test APKs` with `UnknownPluginException: org.jetbrains.kotlin.plugin.compose 2.4.21 not found` after 17 seconds. The only change since the green `bae58ca` was a docs file, so this was treated as a plugin-resolution failure of the runner, and the failed job was re-run unchanged. It passed.
- The separate AYZEN CI and AYZEN Security workflows are red on this branch. They were not examined and are not part of V1's Android scope; whether they fail because of this branch is **unknown**.
- This is CI only. Nothing here was seen on a real device or server.

**V2 (live owner sign-in): BLOCKED.** Needs a real owner account and the Phase 1 server changes deployed; this session cannot reach the server (network settings refuse `ayzen.tech` and `okass.ayzen.tech`). **V3 (compare dashboard and student search with the web console): BLOCKED** for the same reason.

Next: V2 and V3 are for the owner to run (sign in on an emulator or device with the app built from this branch); the exact steps are in the 3D diagnostics notes. Phase 7 should wait for the Phase 6 gate.

## Part 7A-1 — Batch data layer (2026-12-15)

**Status: COMPLETE for the part (data layer, unit tests); CI result is recorded with 7A-2.** No UI.

**Routes read from source** (`coaching-batches.ts`, `coaching-ops.ts`; nothing was called on a server):

| Use | Route | Permission | Answer |
|---|---|---|---|
| List | `GET /api/coaching/dashboard/batches` | `batches.view` | `{today, batches[]}`: id, name, subject, classLevel, teacherName, status, classDays, startTime, endTime, location, monthlyFee, capacity, studentCount, dueBdt, nextSessionDate |
| Detail | `GET /api/coaching/batches/:id` | `batches.view` | `{batch}`: the fields above plus enrolled, institution and curriculum lists, archivedAt |
| Roster | `GET /api/coaching/batches/:id/roster` | `students.view` | `{batch, students[]}`: enrollmentId, studentId, fullName, nickname, joinedAt, feeOverride, dueBdt, testPct |

Errors: 404 `{"error":"Batch not found"}` (also for another workspace's batch), 404 `needsSetup`, 403 `CLIENT_NOT_ALLOWED`, 403.

**Decisions and findings**
- **The list uses `/dashboard/batches`, not `/batches`,** because that is what the web list calls (`okas-api.ts`). It carries teacher, student count, due and next class, which `/batches` does not.
- **The server ignores `?status=` on that route.** The web sends `status=...`, but the handler reads only `q`, so it always returns every batch, archived too. The app sends no filter and the next part filters on each batch's own `status`. Server behaviour, not changed.
- The list is not paginated: at most 200 cards are kept (`BatchList.MAX_ROWS`), `received` says how many the server sent. A roster is bounded by the server's capacity limit (500); at most 500 students are kept.
- `absenceRatePct` is not read (the server sends 0 for "no attendance yet"). Guardian entries and phone numbers of the roster are never read. Cards or students without a positive id or a name are left out; negative money or counts, capacity under 1 and an unknown status become null.
- A record under another id than the one asked for is refused. `BatchResult` is one shared result type for the three calls (`NotFound`, `NoWorkspace`, `AppNotAllowed`, `Forbidden`, `Unreachable`, `SignedOut`).

**Checks**
| Check | Result |
|---|---|
| `core/workspace` unit tests with the JSON stand-in (139 in total: 19 new, 10 parser/mapper and 9 repository) | 139 pass |
| Lines over 140 characters | none |
| Gradle, ktlint, CI, device, comparison with the web list | NOT RUN here |

## Part 7A-2: Batch list screen and ViewModel (status filter, sorting)

**Status: PARTIAL.** Code, unit tests and CI are done (CI green on `cd4907f`), but "matches the web batch list" is NOT verified (no web comparison was possible here).

**What was added** (`app/.../batches/`): `BatchListViewModel` (state, filter, sort, refresh, notice), `visibleBatches` (pure filter + sort), `BatchListRoute`, `BatchListScreen` (status chips, sort chips, pull to refresh, offline notice, empty and unavailable states), `BatchFormat`, previews with sample data only. A Batches tab (owner only) is in the shell; `BatchRepository` is provided in `WorkspaceModule`.

**Behaviour**
- One request per session; filter and sort change what is shown without a new request. A failed refresh keeps the earlier list with a notice; lost access drops it; sign-out resets everything and a late answer is ignored. No automatic retry; a second tap while a request runs is ignored.
- Filter uses each batch's own `status`. A batch with no known status shows only under **All**; it is not guessed active or archived.
- Sort: name (ignoring case, then id), most students, most due. Figures sort descending and a missing figure is last. Nothing is calculated (no seats-left figure); a missing figure is simply not shown ("—" rules: nothing invented).
- Rows are not tappable yet (detail is 7A-3).

**Deliberate differences from the web list (to confirm in V3)**
- The server ignores `?status=` (see 7A-1), so the web's Active and Archived tabs show the same unfiltered list. The app filters locally, so its **Active tab hides archived batches** where the web's may not.
- **All** is an extra filter beyond the web's two tabs.
- The web search box is not ported.

**Checks**
| Check | Result |
|---|---|
| `BatchListViewModelTest` (11) + `BatchFormatTest` (4) with the Kotlin 2.0.21 compiler and stand-ins | 15 pass |
| Mutation: nulls-first instead of nulls-last in the figure sort | caught (1 test fails) |
| Lines over 140; `git diff --check` | none; clean |
| `ShellLayoutTest`, Compose screen, DI wiring, spotless, lint | CI run on `f86adac`: build failed (a missing string, then one spotless line in the 7A-1 repository); both fixed. `cd4907f`: `build` (spotless, lint, unit tests) green; `launch` failed once on a Gradle download timeout (runner), green on rerun, code unchanged |
| Device, web comparison | NOT RUN |
