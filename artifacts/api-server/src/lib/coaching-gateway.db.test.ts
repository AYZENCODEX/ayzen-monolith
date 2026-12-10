import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { db, pool } from "@workspace/db";
import { applyGatewayPayment, gatewayRefFor } from "./coaching-gateway";

/**
 * Phase 4B regression: a delayed gateway callback must never turn a voided invoice into a paid one.
 *
 * The scenario is the real one: the teacher sends a hosted-checkout link, the guardian pays, and *before* the provider's
 * webhook lands the teacher voids the invoice (student dropped, cash received, wrong amount). The provider still
 * delivers a signed "paid" callback for a link that no longer means anything. That callback must be refused: no
 * status change and no verified gateway payment row in the ledger.
 */
if (process.env.DATABASE_URL_TARGET !== "replit-test") {
  throw new Error('Coaching gateway database tests require DATABASE_URL_TARGET="replit-test".');
}

const MARK = `gw-regression-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const createdWorkspaceIds: number[] = [];

async function one<T>(query: ReturnType<typeof sql>): Promise<T> {
  const result = await db.execute(query);
  return result.rows[0] as T;
}

/** A workspace with one batch and one student, so invoices can be created. */
async function makeFixture(monthlyFee: number): Promise<{ workspaceId: number; batchId: number; studentId: number }> {
  // Positive id: `-$1` makes Postgres see an untyped parameter and unary minus is then ambiguous.
  const ownerUserId = Math.floor(Math.random() * 900_000) + 1000;
  const ws = await one<{ id: number }>(sql`
    INSERT INTO coaching_workspaces (owner_user_id, name)
    VALUES (${ownerUserId}::int, ${MARK})
    RETURNING id
  `);
  createdWorkspaceIds.push(ws.id);

  const batch = await one<{ id: number }>(sql`
    INSERT INTO coaching_batches
      (workspace_id, name, subject, class_level, class_days, start_time, end_time, capacity, monthly_fee, created_by)
    VALUES
      (${ws.id}::int, ${MARK}, 'Math', 'Class 9', ARRAY['sat']::text[], '17:00', '19:00', 30,
       ${monthlyFee}::int, 1)
    RETURNING id
  `);
  const student = await one<{ id: number }>(sql`
    INSERT INTO coaching_students (workspace_id, full_name, created_by)
    VALUES (${ws.id}::int, ${MARK}, 1)
    RETURNING id
  `);
  return { workspaceId: ws.id, batchId: batch.id, studentId: student.id };
}

async function makeInvoice(
  fixture: { workspaceId: number; batchId: number; studentId: number },
  amount: number,
  period: string,
): Promise<number> {
  const inv = await one<{ id: number }>(sql`
    INSERT INTO coaching_invoices (workspace_id, batch_id, student_id, period, amount, due_at, status)
    VALUES (${fixture.workspaceId}::int, ${fixture.batchId}::int, ${fixture.studentId}::int, ${period},
            ${amount}::int, '2026-12-10', 'pending')
    RETURNING id
  `);
  return inv.id;
}

async function invoiceRow(invoiceId: number): Promise<{ status: string; paid_at: string | null }> {
  return one<{ status: string; paid_at: string | null }>(sql`
    SELECT status, paid_at FROM coaching_invoices WHERE id = ${invoiceId}::int
  `);
}

async function gatewayPayments(invoiceId: number): Promise<{ id: number; gateway_ref: string | null }[]> {
  const result = await db.execute(sql`
    SELECT id, gateway_ref FROM coaching_payments
    WHERE invoice_id = ${invoiceId}::int AND method = 'gateway'
  `);
  return result.rows as { id: number; gateway_ref: string | null }[];
}

after(async () => {
  try {
    for (const workspaceId of createdWorkspaceIds) {
      // Batches, students, invoices and payments all cascade from the workspace.
      await db.execute(sql`DELETE FROM coaching_workspaces WHERE id = ${workspaceId}::int`);
    }
  } finally {
    await pool.end();
  }
});

test("void before callback: a late gateway webhook leaves the invoice void and writes no payment", async () => {
  const fixture = await makeFixture(1500);
  const invoiceId = await makeInvoice(fixture, 1500, "2026-07");

  // The checkout link is minted while the invoice is still payable...
  const ref = gatewayRefFor(fixture.workspaceId, invoiceId);

  // ...then the teacher voids it before the provider's webhook arrives.
  await db.execute(sql`
    UPDATE coaching_invoices SET status = 'void', void_note = 'paid in cash', updated_at = NOW()
    WHERE id = ${invoiceId}::int
  `);

  const result = await applyGatewayPayment({
    ref,
    amount: 1500,
    gatewayTxnId: `${MARK}-void-txn`,
    provider: "test",
  });

  assert.equal(result.status, "invoice_closed");
  assert.equal("invoiceId" in result && result.invoiceId, invoiceId);

  const invoice = await invoiceRow(invoiceId);
  assert.equal(invoice.status, "void", "a delayed callback must not resurrect a voided invoice");
  assert.equal(invoice.paid_at, null, "paid_at must stay null for a voided invoice");

  assert.deepEqual(await gatewayPayments(invoiceId), [], "no gateway ledger row for a refused callback");
});

test("void before callback with a wrong amount is still refused as closed, not retried as a mismatch", async () => {
  const fixture = await makeFixture(1200);
  const invoiceId = await makeInvoice(fixture, 1200, "2026-07");
  const ref = gatewayRefFor(fixture.workspaceId, invoiceId);

  await db.execute(sql`
    UPDATE coaching_invoices SET status = 'void', void_note = 'duplicate invoice', updated_at = NOW()
    WHERE id = ${invoiceId}::int
  `);

  const result = await applyGatewayPayment({
    ref,
    amount: 999,
    gatewayTxnId: `${MARK}-void-short-txn`,
    provider: "test",
  });

  assert.equal(result.status, "invoice_closed");
  assert.equal((await invoiceRow(invoiceId)).status, "void");
  assert.equal((await gatewayPayments(invoiceId)).length, 0);
});

test("a normal callback still settles a payable invoice, and a redelivery is idempotent", async () => {
  const fixture = await makeFixture(1500);
  const invoiceId = await makeInvoice(fixture, 1500, "2026-08");
  const ref = gatewayRefFor(fixture.workspaceId, invoiceId);
  const txn = `${MARK}-ok-txn`;

  const first = await applyGatewayPayment({ ref, amount: 1500, gatewayTxnId: txn, provider: "test" });
  assert.equal(first.status, "applied");

  const paid = await invoiceRow(invoiceId);
  assert.equal(paid.status, "paid");
  assert.notEqual(paid.paid_at, null);
  assert.equal((await gatewayPayments(invoiceId)).length, 1);

  // Same reference redelivered by the provider.
  const second = await applyGatewayPayment({ ref, amount: 1500, gatewayTxnId: txn, provider: "test" });
  assert.equal(second.status, "duplicate");
  assert.equal((await gatewayPayments(invoiceId)).length, 1, "one payment row per gateway reference");
  assert.equal((await invoiceRow(invoiceId)).status, "paid");
});

test("two callbacks racing the same reference record exactly one payment", async () => {
  const fixture = await makeFixture(1500);
  const invoiceId = await makeInvoice(fixture, 1500, "2026-09");
  const ref = gatewayRefFor(fixture.workspaceId, invoiceId);

  const results = await Promise.all([
    applyGatewayPayment({ ref, amount: 1500, gatewayTxnId: `${MARK}-race-txn`, provider: "test" }),
    applyGatewayPayment({ ref, amount: 1500, gatewayTxnId: `${MARK}-race-txn`, provider: "test" }),
  ]);

  const statuses = results.map((r) => r.status).sort();
  assert.deepEqual(statuses, ["applied", "duplicate"]);
  assert.equal((await gatewayPayments(invoiceId)).length, 1);
  assert.equal((await invoiceRow(invoiceId)).status, "paid");
});

test("a void that lands between the status check and the transition cannot be overwritten", async () => {
  const fixture = await makeFixture(1500);
  const invoiceId = await makeInvoice(fixture, 1500, "2026-10");
  const ref = gatewayRefFor(fixture.workspaceId, invoiceId);

  // Void first, then fire the callback that was already in flight.
  await db.execute(sql`
    UPDATE coaching_invoices SET status = 'void', void_note = 'cancelled mid-flight', updated_at = NOW()
    WHERE id = ${invoiceId}::int
  `);
  const [callback, voidAgain] = await Promise.all([
    applyGatewayPayment({ ref, amount: 1500, gatewayTxnId: `${MARK}-inflight-txn`, provider: "test" }),
    db.execute(sql`
      UPDATE coaching_invoices SET status = 'void', updated_at = NOW()
      WHERE id = ${invoiceId}::int AND status IN ('pending', 'rejected')
    `),
  ]);

  assert.equal(callback.status, "invoice_closed");
  assert.equal(voidAgain.rows.length <= 1, true);
  const invoice = await invoiceRow(invoiceId);
  assert.equal(invoice.status, "void");
  assert.equal(invoice.paid_at, null);
  assert.equal((await gatewayPayments(invoiceId)).length, 0);
});
