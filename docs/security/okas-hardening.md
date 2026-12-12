# Okas hardening pass (security)

Scope: `artifacts/api-server` (Okas coaching, student portal, finance
attachments, ayzen-mailbox, projects list, payment/inbound webhooks).
This note records what changed, the assumption behind each change, and what is
still open. It is not a certification and does not claim the service is
"secure"; it lists verified fixes and named residual risks.

## What changed

### 1. Attachment serving: `Content-Disposition` and `Content-Type`

`src/lib/download-disposition.ts` is now the single place that decides how an
uploaded file is handed back.

- `INLINE_SAFE_TYPES` (pdf, png, jpeg, jpg, gif, webp, bmp, text/plain) are
  served `inline`; everything else is forced to `attachment`, with
  `Content-Type: application/octet-stream` unless the stored type is on the
  allowlist.
- The filename is sanitised (CR/LF/tab to space, `\ / "` to `_`, empty to
  `download`, 180 char cap) and emitted both as `filename=` and
  `filename*=UTF-8''…`.
- Call sites wired: `GET /finance/entries/:id/attachments/:attachmentId?raw=1`,
  the ayzen-mailbox attachment route, and the coaching-gateway invoice PDF
  (which stays `inline` because application/pdf is on the allowlist, so its
  behaviour is unchanged).

Why: both routes previously set the response `Content-Type` from a stored or
sender-controlled value and the finance route used `inline` unconditionally. An
uploaded `text/html` or `image/svg+xml` therefore rendered as a document on the
API origin, which is stored XSS against any user who opened the attachment link.

Assumption: files are re-served from the API origin (not a separate
content-only host), so `attachment` plus `nosniff` is the only barrier.

### 2. JSON response hardening

`src/lib/api-response-hardening.ts` is mounted at `app.use("/api", …)` in
`src/app.ts`, in front of the rate limiter and the router, so 401/404/429 bodies
carry the same headers as successful ones.

- Every `res.json()` under `/api` gets
  `Content-Security-Policy: default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
  and `X-Content-Type-Options: nosniff`.
- `/api/portal/*` additionally gets `Cache-Control: no-store` and
  `Pragma: no-cache` unless the route set its own.

Why scoped to `/api` and to JSON: helmet's CSP is deliberately off process-wide
because the same process serves the SPA shell, and a `default-src 'none'` on an
HTML document breaks the app. A JSON body is never a document, so the strict
policy is safe there. Routes that set their own CSP or `Cache-Control` are not
overwritten.

### 3. Webhook authenticity, fail-closed and replay

- `verifySignature()` in `src/lib/coaching-gateway.ts` now returns `false` for an
  empty secret as well as a missing header. HMAC with an empty key is
  reproducible by anyone who has the body, so a misconfigured deploy must reject
  rather than accept. `gatewayConfig()` already refused to build a config
  without a secret; this is the second line.
- Inbound WhatsApp delivery is now claim-before-side-effect: the provider
  message id is inserted with `ON CONFLICT DO NOTHING` and the handler only runs
  when the insert won. A signature proves a payload is genuine, not that it is
  new; Meta retries deliveries, so the previous code re-ran
  `handleInboundMessage()` (and any downstream charge or reply) on every retry.
- `applyGatewayPayment()` was already idempotent on `gateway_ref` (row locked
  `FOR UPDATE`, status checked before writes, conditional `UPDATE` restricted to
  payable statuses, ledger insert last so a duplicate key rolls the transaction
  back). Confirmed by reading the code; unchanged.

### 4. SQL

`GET /projects` text filters (`type`, `exchangeSubType`, `accountCategory`) were
built with `sql.raw` and hand-escaped quotes. That endpoint requires no auth.
They are now bound parameters
(`src/projects/infrastructure/sql/project-list-filters.ts`).

Other `sql.raw` sites were reviewed and left alone because they are not
confirmed injectable: table and column names come from constant lists, numeric
values are passed through `parseInt`/`parseFloat`, and the remaining string
builders (`project-raw-sets.ts`, the ad-task `PATCH` sets) double single quotes
inside a `standard_conforming_strings = on` connection. See residual risks.

### 5. Dependencies

Verified against the OSV API for the installed versions:

- `axios` 1.19.0 had 12 advisories (6 high: HTTP/2 DNS-lookup bypass, ReDoS,
  socket hijack, redirect bypass) all fixed in 1.20.0. Bumped to `^1.20.0`.
- `nodemailer` 9.0.5 had 14 advisories (2 high: addressparser DoS), fixed across
  9.1.0 to 10.1.4 with no 9.x backport for most. Bumped to `^10.1.4`; the only
  v10 breaking change is Node >= 20 and the repo targets Node 24 (`.nvmrc`).
- `express` 4.22.3, `jsonwebtoken` 9.0.3, `pdfkit` 0.15.2: no advisories returned.

`pnpm audit --audit-level high` runs in `.github/workflows/security.yml`; the
new static regression suites were added to the same workflow.

## Tests

No-DB suites (run in CI, all passing):

- `src/lib/download-disposition.test.ts`
- `src/lib/attachment-disposition-wiring.test.ts` (structural: fails if a route
  goes back to `inline` or echoes a stored/sender-controlled content type)
- `src/lib/api-response-hardening.test.ts` (real Express app, real headers)
- `src/lib/inbound-webhook-idempotency.test.ts`
- `src/projects/infrastructure/sql/project-list-filters.test.ts`

`tsc --noEmit` is clean for `artifacts/api-server` after building `lib/db` and
`lib/api-zod` (`tsc -b`), which the project references require.

## Residual risks (not fixed here)

1. **Tenant isolation is not verified as a whole.** Routes were reviewed
   individually (finance attachments and mailbox attachments both check
   ownership before serving bytes), but no statement-level sweep of every
   query in the service was performed. Do not treat this pass as proof of
   isolation.
2. **Remaining `sql.raw` string builders** (`project-raw-sets.ts`, ad-task
   `PATCH`) rely on single-quote doubling. That is safe while
   `standard_conforming_strings` is `on` (the Postgres default) but breaks if a
   connection sets it `off`. Moving them to bound parameters is the correct
   follow-up.
3. **Advisories with no fix applied:** the OSV batch for the workspace reported
   ~140 findings across ~31 packages with no fix versions attached (dev-only
   tooling such as vite/glob/minimatch among them). Only axios and nodemailer
   were verified and bumped.
4. **In-memory idempotency table** for inbound webhooks needs a real unique
   index on the provider message id to be effective across processes; the helper
   is written for that but the migration was not added in this pass.
5. **No rate-limit or CORS changes were made.** Existing limits were read, not
   audited end to end.
