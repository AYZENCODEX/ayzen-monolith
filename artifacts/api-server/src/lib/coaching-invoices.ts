import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { PAYMENT_LIMITS, periodEnd, periodOf, periodStart, todayInDhaka } from "@ayzen/coaching-core";

/**
 * Create the invoices of `period` ("YYYY-MM") that do not exist yet. One set-based statement, safe to run any number
 * of times and from several instances: the unique index (batch_id, student_id, period) turns repeats into no-ops.
 *
 * Who is billed: an ACTIVE enrollment in an ACTIVE batch of an ACTIVE workspace, joined on or before the last day of the
 * period, whose fee (enrollment override, else batch fee) is above 0. Amount = that fee, snapshotted now.
 * Due date = the workspace's due day, or joined_at + 7 days for someone who joined after the 1st (whichever is later).
 * Keep this in step with `dueDateFor` in @ayzen/coaching-core (the unit tests cover that function).
 *
 * `workspaceId` limits the run to one workspace (the "Generate now" button); omit it for the daily sweep.
 */
export async function generateInvoices(opts: { period: string; workspaceId?: number }): Promise<{ created: number }> {
  const { period, workspaceId } = opts;
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  const only = workspaceId === undefined ? sql`` : sql`AND e.workspace_id = ${workspaceId}::int`;

  const result: any = await db.execute(sql`
    INSERT INTO coaching_invoices (workspace_id, batch_id, student_id, enrollment_id, period, amount, due_at)
    SELECT e.workspace_id, e.batch_id, e.student_id, e.id, ${period}::text,
           COALESCE(e.fee_override, b.monthly_fee) - disc.off,
           CASE WHEN e.joined_at > ${periodStart(period)}::date
                THEN GREATEST(
                       make_date(${year}::int, ${month}::int, COALESCE(ps.invoice_due_day, ${PAYMENT_LIMITS.defaultDueDay}::int)),
                       e.joined_at + ${PAYMENT_LIMITS.newJoinGraceDays}::int)
                ELSE make_date(${year}::int, ${month}::int, COALESCE(ps.invoice_due_day, ${PAYMENT_LIMITS.defaultDueDay}::int))
           END
    FROM coaching_enrollments e
    JOIN coaching_batches b ON b.id = e.batch_id
    JOIN coaching_workspaces w ON w.id = e.workspace_id
    LEFT JOIN coaching_payment_settings ps ON ps.workspace_id = e.workspace_id
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(CASE d.kind WHEN 'percent' THEN round(COALESCE(e.fee_override, b.monthly_fee) * LEAST(d.value, 100) / 100.0) ELSE d.value END), 0)::int AS off
      FROM coaching_discounts d
      WHERE d.workspace_id = e.workspace_id AND d.student_id = e.student_id AND d.active
        AND (d.batch_id IS NULL OR d.batch_id = e.batch_id)
    ) disc
    WHERE e.status = 'active'
      AND b.status = 'active'
      AND w.status = 'active'
      AND e.joined_at <= ${periodEnd(period)}::date
      AND COALESCE(e.fee_override, b.monthly_fee) - disc.off > 0
      ${only}
    ON CONFLICT (batch_id, student_id, period) WHERE status <> 'void' DO NOTHING
    RETURNING id
  `);
  return { created: Number(result?.rowCount ?? result?.rows?.length ?? 0) };
}

/** The daily job: invoices for the current Bangladesh month, for every workspace. */
export async function runInvoiceSweep(now: Date = new Date()): Promise<{ period: string; created: number }> {
  const period = periodOf(todayInDhaka(now));
  const { created } = await generateInvoices({ period });
  return { period, created };
}

/**
 * Why "Create invoices" can come back with nothing: tells the owner how many active students were left out
 * because their batch (or their own fee) is 0, so the silence is explainable. Workspace-scoped, read-only.
 */
export async function invoiceGaps(workspaceId: number, period: string): Promise<{ noFee: number; billable: number; invoiced: number }> {
  const r: any = await db.execute(sql`
    SELECT
      count(*) FILTER (WHERE COALESCE(e.fee_override, b.monthly_fee) <= 0)::int AS "noFee",
      count(*) FILTER (WHERE COALESCE(e.fee_override, b.monthly_fee) > 0)::int AS "billable",
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM coaching_invoices i WHERE i.batch_id = e.batch_id AND i.student_id = e.student_id AND i.period = ${period} AND i.status <> 'void'))::int AS "invoiced"
    FROM coaching_enrollments e
    JOIN coaching_batches b ON b.id = e.batch_id
    WHERE e.workspace_id = ${workspaceId}::int AND e.status = 'active' AND b.status = 'active'
      AND e.joined_at <= ${periodEnd(period)}::date`);
  const row = (r?.rows ?? [])[0] ?? {};
  return { noFee: Number(row.noFee ?? 0), billable: Number(row.billable ?? 0), invoiced: Number(row.invoiced ?? 0) };
}
