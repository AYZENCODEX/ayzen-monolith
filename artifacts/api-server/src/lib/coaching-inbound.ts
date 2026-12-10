/**
 * Phase 5 — inbound WhatsApp replies from guardians.
 *
 * Meta's webhook hands us a phone number and a body, nothing else: no workspace, no student. Every lookup here is
 * therefore explicit about ambiguity, because a "paid" claim or a STOP that lands in the wrong workspace hits another
 * teacher's student. A number is only acted on when it resolves to exactly one workspace and one open invoice; anything
 * else is refused with an outcome that says why nothing happened.
 *
 * A guardian saying "paid" opens a *claim* — a teacher still verifies it. The claim row and the invoice's `claimed`
 * status are written in the same transaction, so Verify Requests can always confirm or reject it (confirm/reject only
 * accept a `claimed` invoice).
 */

import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { nextInvoiceStatus, parseInboundIntent } from "@ayzen/coaching-core";
import { notifyStudent } from "./coaching-messaging";

/** Phone numbers arrive as "8801..." with no plus; compare on the last 10 digits. */
export function tailDigits(value: string): string {
  return String(value ?? "").replace(/\D/g, "").slice(-10);
}

export type GuardianMatch = {
  id: number;
  workspaceId: number;
  studentId: number;
  fullName: string;
};

export type InboundResolution =
  | { status: "invalid_phone" }
  | { status: "no_match" }
  | { status: "ambiguous_workspace"; workspaces: number[] }
  | { status: "ok"; workspaceId: number; guardians: GuardianMatch[] };

export type OpenInvoice = { id: number; studentId: number; amount: number; period: string; dueAt: string };

export type ClaimOutcome = "claim_opened" | "claim_exists" | "claim_blocked";

export type BalanceNotice = {
  workspaceId: number;
  studentId: number;
  studentName: string;
  invoiceId: number;
  amount: number;
  period: string;
  dueAt: string;
};

/**
 * Everything in this module that touches the database goes through here, so the decision logic can be exercised without
 * a database in the regression test.
 */
export type InboundDeps = {
  findGuardians: (tail: string) => Promise<GuardianMatch[]>;
  openInvoices: (workspaceId: number, studentIds: number[]) => Promise<OpenInvoice[]>;
  openClaim: (workspaceId: number, invoiceId: number) => Promise<ClaimOutcome>;
  optOut: (workspaceId: number, guardianIds: number[]) => Promise<void>;
  sendBalance: (notice: BalanceNotice) => Promise<unknown>;
};

/**
 * Every guardian row whose phone ends with `tail`. Deliberately NOT limited to one row: the old `ORDER BY id LIMIT 1`
 * decided a workspace by the smallest guardian id on the platform, which is how a number shared by two coaching centres
 * got one centre's claim.
 */
export async function findGuardianMatches(tail: string): Promise<GuardianMatch[]> {
  if (tail.length < 10) return [];
  const res = await db.execute(sql`
    SELECT g.id, g.workspace_id, g.student_id, s.full_name
    FROM coaching_guardians g
    JOIN coaching_students s ON s.id = g.student_id AND s.workspace_id = g.workspace_id
    WHERE right(regexp_replace(coalesce(g.phone, ''), '\\D', '', 'g'), 10) = ${tail}
    ORDER BY g.workspace_id ASC, g.id ASC
  `);
  return (res.rows as { id: number; workspace_id: number; student_id: number; full_name: string }[]).map((r) => ({
    id: r.id,
    workspaceId: r.workspace_id,
    studentId: r.student_id,
    fullName: r.full_name,
  }));
}

/** The earliest invoice still claimable (pending / rejected) for each of these students, in one workspace. */
export async function openInvoicesFor(workspaceId: number, studentIds: number[]): Promise<OpenInvoice[]> {
  if (studentIds.length === 0) return [];
  const res = await db.execute(sql`
    SELECT DISTINCT ON (i.student_id) i.id, i.student_id, i.amount, i.period, i.due_at
    FROM coaching_invoices i
    WHERE i.workspace_id = ${workspaceId}::int
      AND i.student_id = ANY(${studentIds}::int[])
      AND i.status IN ('pending', 'rejected')
    ORDER BY i.student_id ASC, i.due_at ASC
  `);
  return (res.rows as { id: number; student_id: number; amount: number; period: string; due_at: string }[]).map((r) => ({
    id: r.id,
    studentId: r.student_id,
    amount: r.amount,
    period: r.period,
    dueAt: String(r.due_at),
  }));
}

/**
 * Open a cash claim from a guardian's WhatsApp "paid", and move the invoice to `claimed` in the same transaction.
 * Without that status flip the claim is a dead row: confirm/reject only accepts a `claimed` invoice and the teacher got
 * a 409 instead of a reviewed payment. The invoice is locked first, so two guardians replying at once cannot both claim.
 */
export async function openWhatsappClaim(workspaceId: number, invoiceId: number): Promise<ClaimOutcome> {
  return db.transaction(async (tx) => {
    const inv = await tx.execute(sql`
      SELECT id, status, amount
      FROM coaching_invoices
      WHERE id = ${invoiceId}::int AND workspace_id = ${workspaceId}::int
      FOR UPDATE
    `);
    const row = inv.rows[0] as { id: number; status: string; amount: number } | undefined;
    if (!row) return "claim_blocked" as ClaimOutcome;
    const next = nextInvoiceStatus(row.status, "claim");
    if (!next) return "claim_blocked" as ClaimOutcome;

    const existing = await tx.execute(sql`
      SELECT id FROM coaching_payments
      WHERE workspace_id = ${workspaceId}::int AND invoice_id = ${row.id}::int AND status = 'claimed'
      LIMIT 1
    `);
    if (existing.rows.length > 0) return "claim_exists" as ClaimOutcome;

    await tx.execute(sql`
      INSERT INTO coaching_payments (workspace_id, invoice_id, method, amount, status, claim_source, note, claimed_at)
      VALUES (${workspaceId}::int, ${row.id}::int, 'cash', ${row.amount}::int, 'claimed', 'whatsapp',
              ${'Guardian replied "paid" on WhatsApp'}, now())
    `);
    await tx.execute(sql`
      UPDATE coaching_invoices SET status = ${next}, updated_at = now()
      WHERE id = ${row.id}::int AND workspace_id = ${workspaceId}::int
    `);
    return "claim_opened" as ClaimOutcome;
  });
}

const defaultDeps: InboundDeps = {
  findGuardians: findGuardianMatches,
  openInvoices: openInvoicesFor,
  openClaim: openWhatsappClaim,
  optOut: async (workspaceId, guardianIds) => {
    // STOP is per number, not per child: opt every guardian row this number uses inside the one resolved workspace out,
    // so a second child's alerts do not keep arriving after a parent unsubscribed.
    await db.execute(sql`
      UPDATE coaching_guardians SET whatsapp_opt_in = false, updated_at = now()
      WHERE workspace_id = ${workspaceId}::int AND id = ANY(${guardianIds}::int[])
    `);
  },
  sendBalance: (n) =>
    notifyStudent({
      workspaceId: n.workspaceId,
      studentId: n.studentId,
      template: "payment_due",
      invoiceId: n.invoiceId,
      dedupeKey: `balance-${n.invoiceId}-${new Date().toISOString().slice(0, 10)}`,
      ctx: { student: n.studentName, amount: n.amount, period: n.period, due: n.dueAt.slice(0, 10) },
    }),
};

/**
 * Turn a phone number into a single workspace, or explain why it cannot be one. The same number can be a guardian in two
 * coaching centres; guessing (the old "first row wins") is exactly what misrouted claims and STOPs.
 */
export async function resolveInboundGuardian(
  tail: string,
  deps: Pick<InboundDeps, "findGuardians"> = defaultDeps,
): Promise<InboundResolution> {
  if (tail.length < 10) return { status: "invalid_phone" };
  const matches = await deps.findGuardians(tail);
  if (matches.length === 0) return { status: "no_match" };
  const workspaces = [...new Set(matches.map((m) => m.workspaceId))].sort((a, b) => a - b);
  if (workspaces.length > 1) return { status: "ambiguous_workspace", workspaces };
  const workspaceId = workspaces[0];
  return { status: "ok", workspaceId, guardians: matches.filter((m) => m.workspaceId === workspaceId) };
}

export type InboundResult = {
  intent: string;
  outcome: string;
  workspaceId: number | null;
  guardianId: number | null;
};

/**
 * The whole inbound decision for one message: resolve the number, then act (or refuse). Never throws on a bad reply —
 * the outcome string is the audit trail written to coaching_whatsapp_inbound.
 */
export async function handleInboundMessage(
  input: { from: string; text: string },
  deps: InboundDeps = defaultDeps,
): Promise<InboundResult> {
  const intent = parseInboundIntent(input.text);
  const resolved = await resolveInboundGuardian(tailDigits(input.from), deps);

  if (resolved.status === "invalid_phone") {
    return { intent, outcome: "invalid_phone", workspaceId: null, guardianId: null };
  }
  if (resolved.status === "no_match") {
    return { intent, outcome: "logged", workspaceId: null, guardianId: null };
  }
  if (resolved.status === "ambiguous_workspace") {
    // The same number is a guardian in several workspaces: nothing can be attributed safely, so nothing is done.
    return { intent, outcome: "ambiguous_workspace", workspaceId: null, guardianId: null };
  }

  const { workspaceId, guardians } = resolved;
  const firstGuardianId = guardians[0]?.id ?? null;

  if (intent === "stop") {
    await deps.optOut(workspaceId, guardians.map((g) => g.id));
    return { intent, outcome: "opted_out", workspaceId, guardianId: firstGuardianId };
  }

  if (intent === "paid" || intent === "balance") {
    const invoices = await deps.openInvoices(workspaceId, [...new Set(guardians.map((g) => g.studentId))]);
    // Two children on one number with two open invoices: the reply does not say which one it is about.
    if (invoices.length > 1) {
      return { intent, outcome: "ambiguous_student", workspaceId, guardianId: null };
    }
    const inv = invoices[0];
    if (!inv) return { intent, outcome: "nothing_due", workspaceId, guardianId: firstGuardianId };

    if (intent === "paid") {
      const outcome = await deps.openClaim(workspaceId, inv.id);
      return { intent, outcome, workspaceId, guardianId: firstGuardianId };
    }

    const student = guardians.find((g) => g.studentId === inv.studentId) ?? guardians[0];
    await deps.sendBalance({
      workspaceId,
      studentId: inv.studentId,
      studentName: student?.fullName ?? "",
      invoiceId: inv.id,
      amount: inv.amount,
      period: inv.period,
      dueAt: inv.dueAt,
    });
    return { intent, outcome: "balance_sent", workspaceId, guardianId: firstGuardianId };
  }

  return { intent, outcome: "logged", workspaceId, guardianId: firstGuardianId };
}
