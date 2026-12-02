# Coaching app: Phase 4A (invoices, due list, cash claims)

Apply on top of Phase 0-3B. **4A scope:** monthly invoices (auto-generated), Payment Batch, Due List, cash claim + teacher verify, Invoices list.
**4B (next):** gateway adapter + webhook (signature check, idempotency), invoice PDF (pdfkit) on confirm, "payment not received" message hook. Those need the gateway merchant account; the 4A schema already has the columns (`method = 'gateway'`, `gateway_ref` with a unique index).

## New
- `migrations/137_coaching_payments.sql` — `coaching_payment_settings`, `coaching_invoices`, `coaching_payments`
- `lib/db/src/schema/coaching-payments.ts`
- `packages/coaching-core/src/payments.mjs` + `test/payments.test.mjs`
- `artifacts/api-server/src/lib/coaching-invoices.ts` (generator), `lib/coaching-invoice-cron.ts`, `routes/coaching-payments.ts`
- `artifacts/ayzen/src/lib/coaching-payments-api.ts`, `components/coaching/payment-parts.tsx`
- `pages/coaching/payments-batch.tsx`, `due-list.tsx`, `verify-requests.tsx`, `invoices.tsx`

## REPLACES
`packages/coaching-core/src/index.mjs`, `index.d.ts`, `artifacts/ayzen/src/pages/coaching/page.tsx`.

## Wiring (snippets in `wiring/*.phase4a.append.txt`)
1. `lib/db/src/schema/index.ts` -> `db-schema-index.phase4a.append.txt`.
2. `artifacts/api-server/src/lib/schema-migrations.ts` -> `schema-migrations.phase4a.append.txt` inside `MIGRATIONS`, after the 136 entries.
3. `artifacts/api-server/src/routes/index.ts` -> `api-routes-index.phase4a.append.txt`.
4. `artifacts/api-server/src/index.ts` -> `api-server-index.phase4a.append.txt` (import + `startCoachingInvoiceCron();` after `startFinanceLateFeeCron();`).
5. `pnpm install`, `pnpm typecheck`, `pnpm --filter @ayzen/coaching-core test` (63 tests should pass).
The cumulative files (`wiring/*.append.txt`) already include everything for a fresh install.

## How billing works
- **Who is billed:** every active enrollment in an active batch of an active workspace, joined on or before the last day of the month, with a fee above 0 (enrollment fee override, else the batch fee). The amount is a snapshot, so changing the batch fee later does not rewrite old invoices.
- **When:** a cron at 00:30 Bangladesh time (`COACHING_INVOICE_CRON` overrides it) plus one catch-up run a minute after server start. It is idempotent: a unique index on (batch, student, month) means running twice, or on two servers, creates nothing extra. A student enrolled today is billed by tonight's run, or at once with **Create this month's invoices now**.
- **Due date:** day 10 of the month (changeable on Payment Batch, 1-28, applies to new invoices). A student who joins after the 1st gets at least 7 days: due = the later of the due day and join date + 7.
- A student who joins mid-month is billed the **full** month (no proration).
- Archived batches and paused workspaces are not billed. Dropped students keep invoices already created; use **Cancel invoice** if one should not count.

## Invoice lifecycle
`pending` -> `claimed` (guardian says paid) -> `paid` (teacher confirms) or `rejected` (teacher: not received; the guardian can claim again).
`pending` / `rejected` -> `paid` directly with **Mark paid (cash)** (teacher has the cash in hand), or -> `void`.
"Due / overdue" is **derived** (pending and past its due date), not stored, so nothing has to flip at midnight. A claimed invoice cannot be marked paid or cancelled: confirm or reject the claim first. Paid and cancelled invoices are final (no refunds yet).

## Screens (all owner-only: assistants have no `payments.*` permission)
- **Payment Batch** (`/coaching/payments`, also `/coaching/batches/payment`): month picker, totals, per-batch billed / collected / still to collect / overdue with a collection bar, waiting-claims banner, due-day setting.
- **Due List** (`/coaching/payments/due`): unpaid invoices, oldest due first, "N days late", guardian phone (tap to call), search by name / nickname / phone, batch filter, Overdue or All unpaid. Actions: Mark paid (cash), Guardian says paid, Cancel invoice.
- **Verify Requests** (`/coaching/payments/verify`): claims waiting, oldest first: Confirm (money received) or Not received (optional reason).
- **Invoices** (`/coaching/payments/invoices`): month / status / batch / search, pagination, same actions.

## API
| Method + path | Needs | Purpose |
|---|---|---|
| `GET /api/coaching/payments/overview?period=` | payments.view | Payment Batch numbers |
| `GET /api/coaching/payments/due?batchId=&q=&scope=overdue\|all` | payments.view | Due List |
| `GET /api/coaching/invoices?period=&status=&batchId=&q=&limit=&offset=` | payments.view | Invoices |
| `GET /api/coaching/payments/claims` | payments.verify | Verify Requests |
| `POST /api/coaching/payments/generate` | payments.verify | create this month's missing invoices |
| `PUT /api/coaching/payments/settings` `{ invoiceDueDay }` | payments.verify | due day |
| `POST /api/coaching/invoices/:id/claim` `{ note? }` | payments.verify | record a cash claim |
| `POST /api/coaching/invoices/:id/mark-paid` `{ note? }` | payments.verify | cash received, claim + verify in one step |
| `POST /api/coaching/invoices/:id/void` `{ note? }` | payments.verify | cancel an invoice |
| `POST /api/coaching/payments/:id/confirm` | payments.verify | confirm a claim |
| `POST /api/coaching/payments/:id/reject` `{ reason? }` | payments.verify | reject a claim |

Every write locks the invoice row (`FOR UPDATE`), re-checks its state and answers 409 `INVALID_STATE` / `CLAIM_ALREADY_HANDLED` if the screen was stale, so a double tap or two people acting at once cannot pay or review twice.

## Differences from the roadmap
- `due` is derived, not a stored status (above). Stored: pending, claimed, paid, rejected, void.
- Invoices are unique per (batch, student, month) rather than per enrollment, so dropping and re-enrolling in the same month cannot bill twice. `enrollment_id` is still stored.
- The guardian's own "paid" claim arrives in Phase 5 (WhatsApp reply). Until then the teacher records it with **Guardian says paid**; the same claim row and Verify screen are used, `claim_source` will be `whatsapp`.
- Full-amount payments only (no partial payments).
- Not in 4A: PDF invoice, gateway, any message sending, audit log / rate limit (Phase 9).

## Not verified
Same as before: only the `coaching-core` tests ran (63 pass). The new TS/TSX was syntax-checked, and a loose type check (external packages unresolved) showed nothing in the new files beyond missing-types noise. **The SQL has never run on Postgres**, notably the set-based `INSERT ... SELECT ... ON CONFLICT` in `lib/coaching-invoices.ts` and the correlated guardian-phone subquery in `routes/coaching-payments.ts`; expect to fix small things on first run.
Click-through: set a batch fee > 0 and enrol 3 students; run Create invoices now (3 created), run it again (0 created); mark one paid, record a claim on another and confirm it, record a claim on the third and reject it, then claim again; try double-tapping Confirm; change the due day and check a new student's due date; try the API as an assistant (403).
