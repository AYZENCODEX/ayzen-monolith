/**
 * Regression coverage for the four bugs from the second Okas audit.
 *
 * Same posture as coaching-okas-fixes.test.ts: the behaviour lives in drizzle/SQL strings against a live database, so
 * these are source + migration assertions. Each one names the exact hole it locks:
 *
 *   #1 void invoice blocks the corrected one -> the unique (batch_id, student_id, period) index counted void rows, so a
 *      teacher who voided a wrong invoice could not create or generate the right one, and the gap checker called the
 *      student invoiced.
 *   #2 mark-paid after a partial payment -> the route wrote the FULL invoice amount again on top of the verified 500,
 *      inflating the ledger past the invoice and reporting an overpaid job as settled.
 *   #3 monthly collected vs method breakdown -> `collected` came from invoices with status = 'paid' while the breakdown
 *      came from verified payment rows, so the two numbers disagreed the moment an invoice was partially paid.
 *   #4 due-date display -> a DATE column was parsed as UTC midnight and compared with the current clock, so an invoice
 *      read as overdue on its due date for the whole Dhaka morning.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");
const repo = (rel: string) => readFileSync(join(here, "..", "..", "..", "..", rel), "utf8");

test("bug 1: the invoice uniqueness index skips void rows, in the migration and at boot", () => {
  const migration = repo("migrations/151_coaching_invoice_void_reissue.sql");
  // The old all-rows index has to go, or the partial one is dead weight next to it.
  assert.match(migration, /DROP INDEX IF EXISTS coaching_invoices_batch_student_period_idx/);
  assert.match(
    migration,
    /CREATE UNIQUE INDEX IF NOT EXISTS coaching_invoices_batch_student_period_active_idx\s+ON coaching_invoices\(batch_id, student_id, period\)\s+WHERE status <> 'void'/,
  );
  // The same statements run at boot, so a database that never replays the file still converges.
  const boot = src("lib/schema-migrations.ts");
  assert.match(boot, /DROP INDEX IF EXISTS coaching_invoices_batch_student_period_idx/);
  assert.match(boot, /coaching_invoices_batch_student_period_active_idx ON coaching_invoices\(batch_id, student_id, period\) WHERE status <> 'void'/);
  // And nothing still creates the unconditional index.
  assert.doesNotMatch(boot, /CREATE UNIQUE INDEX IF NOT EXISTS coaching_invoices_batch_student_period_idx ON/);
});

test("bug 1: manual create and generate both use the partial conflict target", () => {
  // ON CONFLICT must name the same predicate as the index, otherwise Postgres cannot infer it.
  const route = src("routes/coaching-payments.ts");
  const create = route.slice(route.indexOf("INSERT INTO coaching_invoices (workspace_id"), route.indexOf("const id = (r?.rows ?? [])[0]?.id;"));
  assert.match(create, /ON CONFLICT \(batch_id, student_id, period\) WHERE status <> 'void' DO NOTHING/);

  const generate = src("lib/coaching-invoices.ts");
  assert.match(generate, /ON CONFLICT \(batch_id, student_id, period\) WHERE status <> 'void' DO NOTHING/);
  // A void invoice no longer counts as "invoiced" for the gap report.
  assert.match(generate, /i\.period = \$\{period\} AND i\.status <> 'void'/);
});

test("bug 1: voiding stays terminal, so a void row is never revived into the live slot", () => {
  const core = readFileSync(join(here, "..", "..", "..", "..", "packages", "coaching-core", "src", "payments.mjs"), "utf8");
  // A void invoice can only be reached from pending/rejected, and nothing leaves void.
  assert.match(core, /void: \{ from: \["pending", "rejected"\], to: "void" \}/);
  assert.match(core, /if \(r\.status === "void"\) continue;/);
});

test("bug 2: mark-paid collects only the outstanding remainder, from the verified ledger", () => {
  const route = src("routes/coaching-payments.ts");
  const helper = route.slice(route.indexOf("async function outstandingFor"), route.indexOf("async function claimDriftedInvoice"));
  assert.match(helper, /SUM\(\$\{P\.amount\}\)/);
  assert.match(helper, /eq\(P\.status, "verified"\)/);
  assert.match(helper, /outstandingAmount\(inv\.amount/);
  assert.match(helper, /ALREADY_SETTLED/);

  const markPaid = route.slice(route.indexOf('"/coaching/invoices/:id/mark-paid"'), route.indexOf('"/coaching/invoices/:id/void"'));
  assert.match(markPaid, /const outstanding = await outstandingFor\(tx, inv\)/);
  assert.match(markPaid, /amount: outstanding, status: "verified"/);
  // The full amount is exactly the bug: no second record of money already collected.
  assert.doesNotMatch(markPaid, /amount: inv\.amount, status:/);
});

test("bug 2: a manual claim records the remainder too", () => {
  const route = src("routes/coaching-payments.ts");
  const claim = route.slice(route.indexOf('"/coaching/invoices/:id/claim"'), route.indexOf('"/coaching/invoices/:id/mark-paid"'));
  assert.match(claim, /amount: outstanding, status: "claimed"/);
  assert.doesNotMatch(claim, /amount: inv\.amount, status:/);
});

test("bug 3: collected totals and the method breakdown both come from verified payments", () => {
  const route = src("routes/coaching-payments.ts");
  const revenue = route.slice(route.indexOf('"/coaching/payments/revenue"'), route.indexOf('"/coaching/payments/claims"'));
  // Monthly + per-batch collected: sum of verified payment rows, joined by invoice.
  assert.match(revenue, /COALESCE\(sum\(v\.paid\), 0\)::int AS collected/);
  assert.match(revenue, /FROM coaching_payments p\s+WHERE p\.workspace_id = \$\{m\.workspaceId\} AND p\.status = 'verified'/);
  // The invoice-status reading is what disagreed with the breakdown.
  assert.doesNotMatch(revenue, /FILTER \(WHERE status = 'paid'\)/);
  assert.doesNotMatch(revenue, /FILTER \(WHERE i\.status = 'paid'\)/);
  // Breakdown unchanged in source, still verified-only, so the two reconcile.
  assert.match(revenue, /p\.status = 'verified' AND i\.period >= \$\{from\} GROUP BY p\.method/);
});

test("bug 4: the portal compares calendar dates in the business timezone", () => {
  const authz = src("portal/portal-authz.ts");
  assert.doesNotMatch(authz, /due\.getTime\(\) < today\.getTime\(\)/);
  assert.match(authz, /dueDateIso\(invoice\.dueAt\)/);
  assert.match(authz, /todayInDhaka\(today\)/);
  assert.match(authz, /isOverdue\(dueIso, todayIso\)/);
  assert.match(authz, /dueAt: dueIso/);
});
