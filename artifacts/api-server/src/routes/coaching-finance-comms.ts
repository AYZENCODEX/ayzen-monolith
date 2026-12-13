import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "@workspace/db";
import { MESSAGE_LIMITS, MESSAGE_TEMPLATES, isIsoDate, todayInDhaka } from "@ayzen/coaching-core";
import { requireAuth } from "../middlewares/auth";
import { sensitiveWriteLimiter } from "../middlewares/security";
import { requireCoachingPermission } from "../lib/coaching-access";
import { enqueueMessage } from "../lib/coaching-messaging";

/**
 * Phase 3 — discounts & scholarships, expenses, message templates and broadcast.
 * Reads need payments.view / guardian.view; writes need payments.verify / settings.manage (owner in practice).
 */
const router = Router();
const rows = (r: unknown): Array<Record<string, any>> => ((r as { rows?: Array<Record<string, any>> }).rows ?? []);
const int = (v: unknown) => (typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN);

// ---------- discounts ----------

router.get("/coaching/discounts", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const r = await db.execute(sql`
    SELECT d.id, d.student_id, s.full_name, d.batch_id, b.name AS batch_name, d.kind, d.value, d.reason, d.active, d.created_at
    FROM coaching_discounts d
    JOIN coaching_students s ON s.id = d.student_id
    LEFT JOIN coaching_batches b ON b.id = d.batch_id
    WHERE d.workspace_id = ${m.workspaceId}::int
    ORDER BY d.active DESC, d.id DESC LIMIT 300`);
  res.json({
    discounts: rows(r).map((x) => ({
      id: x.id, studentId: x.student_id, studentName: x.full_name, batchId: x.batch_id, batchName: x.batch_name,
      kind: x.kind, value: x.value, reason: x.reason, active: x.active, createdAt: x.created_at,
    })),
  });
});

router.post("/coaching/discounts", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const studentId = int(b.studentId);
  const batchId = b.batchId === null || b.batchId === undefined || b.batchId === "" ? null : int(b.batchId);
  const kind = b.kind === "percent" || b.kind === "amount" ? b.kind : null;
  const value = int(b.value);
  if (!Number.isInteger(studentId) || studentId <= 0) { res.status(400).json({ error: "Pick a student" }); return; }
  if (batchId !== null && (!Number.isInteger(batchId) || batchId <= 0)) { res.status(400).json({ error: "Invalid batch" }); return; }
  if (!kind) { res.status(400).json({ error: "Choose percent or fixed amount" }); return; }
  if (!Number.isInteger(value) || value <= 0 || (kind === "percent" && value > 100) || value > 10_000_000) {
    res.status(400).json({ error: kind === "percent" ? "Percent must be 1-100" : "Amount must be a whole number above 0" });
    return;
  }
  const ok = rows(await db.execute(sql`SELECT id FROM coaching_students WHERE id = ${studentId}::int AND workspace_id = ${m.workspaceId}::int`))[0];
  if (!ok) { res.status(404).json({ error: "Student not found" }); return; }
  const reason = typeof b.reason === "string" ? b.reason.trim().slice(0, 200) || null : null;
  const r = await db.execute(sql`
    INSERT INTO coaching_discounts (workspace_id, student_id, batch_id, kind, value, reason)
    VALUES (${m.workspaceId}::int, ${studentId}::int, ${batchId}::int, ${kind}, ${value}::int, ${reason}) RETURNING id`);
  res.json({ id: rows(r)[0]?.id });
});

router.post("/coaching/discounts/:id/active", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const id = int(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  const active = (req.body as { active?: unknown } | undefined)?.active !== false;
  await db.execute(sql`UPDATE coaching_discounts SET active = ${active} WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int`);
  res.json({ ok: true });
});

router.delete("/coaching/discounts/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const id = int(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.execute(sql`DELETE FROM coaching_discounts WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int`);
  res.json({ ok: true });
});

// ---------- expenses ----------

router.get("/coaching/expenses", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.view");
  if (!m) return;
  const month = typeof req.query.month === "string" && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : todayInDhaka().slice(0, 7);
  const list = rows(await db.execute(sql`
    SELECT id, category, amount, spent_on, note FROM coaching_expenses
    WHERE workspace_id = ${m.workspaceId}::int AND to_char(spent_on, 'YYYY-MM') = ${month}
    ORDER BY spent_on DESC, id DESC LIMIT 300`));
  const payroll = Number(rows(await db.execute(sql`
    SELECT COALESCE(SUM(monthly_pay), 0)::int AS p FROM coaching_teachers WHERE workspace_id = ${m.workspaceId}::int AND status = 'active'`))[0]?.p ?? 0);
  const total = list.reduce((n, x) => n + Number(x.amount), 0);
  const byCategory: Record<string, number> = {};
  for (const x of list) byCategory[x.category] = (byCategory[x.category] ?? 0) + Number(x.amount);
  res.json({
    month, total, payroll,
    byCategory: Object.entries(byCategory).map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
    expenses: list.map((x) => ({ id: x.id, category: x.category, amount: x.amount, spentOn: String(x.spent_on).slice(0, 10), note: x.note })),
  });
});

router.post("/coaching/expenses", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const category = typeof b.category === "string" ? b.category.trim().slice(0, 60) : "";
  const amount = int(b.amount);
  const spentOn = typeof b.spentOn === "string" && isIsoDate(b.spentOn) ? b.spentOn : todayInDhaka();
  if (!category) { res.status(400).json({ error: "Category is required (rent, utilities, supplies...)" }); return; }
  if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000_000) { res.status(400).json({ error: "Amount must be a whole number above 0" }); return; }
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 300) || null : null;
  const r = await db.execute(sql`
    INSERT INTO coaching_expenses (workspace_id, category, amount, spent_on, note)
    VALUES (${m.workspaceId}::int, ${category}, ${amount}::int, ${spentOn}::date, ${note}) RETURNING id`);
  res.json({ id: rows(r)[0]?.id });
});

router.delete("/coaching/expenses/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "payments.verify", { write: true });
  if (!m) return;
  const id = int(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.execute(sql`DELETE FROM coaching_expenses WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int`);
  res.json({ ok: true });
});

// ---------- message templates & broadcast ----------

router.get("/coaching/message-templates", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "guardian.view");
  if (!m) return;
  const r = await db.execute(sql`SELECT id, name, body FROM coaching_message_templates WHERE workspace_id = ${m.workspaceId}::int ORDER BY id DESC LIMIT 100`);
  res.json({ templates: rows(r) });
});

router.post("/coaching/message-templates", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 60) : "";
  const body = typeof b.body === "string" ? b.body.trim() : "";
  if (!name || !body) { res.status(400).json({ error: "Name and message are both required" }); return; }
  if (body.length > MESSAGE_LIMITS.bodyMax) { res.status(400).json({ error: `Message is over ${MESSAGE_LIMITS.bodyMax} characters` }); return; }
  const r = await db.execute(sql`INSERT INTO coaching_message_templates (workspace_id, name, body) VALUES (${m.workspaceId}::int, ${name}, ${body}) RETURNING id`);
  res.json({ id: rows(r)[0]?.id });
});

router.delete("/coaching/message-templates/:id", requireAuth, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;
  const id = int(req.params.id);
  if (!Number.isInteger(id)) { res.status(400).json({ error: "Invalid id" }); return; }
  await db.execute(sql`DELETE FROM coaching_message_templates WHERE id = ${id}::int AND workspace_id = ${m.workspaceId}::int`);
  res.json({ ok: true });
});

const BROADCAST_MAX = 500;

/** POST /coaching/broadcast { audience: "all" | "batch", batchId?, body, preview? } — one announcement to each student's primary guardian. */
router.post("/coaching/broadcast", requireAuth, sensitiveWriteLimiter, async (req, res): Promise<void> => {
  const m = await requireCoachingPermission(req, res, "settings.manage", { write: true });
  if (!m) return;
  const b = (req.body ?? {}) as Record<string, unknown>;
  const body = typeof b.body === "string" ? b.body.trim() : "";
  const audience = b.audience === "batch" ? "batch" : "all";
  const batchId = audience === "batch" ? int(b.batchId) : null;
  if (!body) { res.status(400).json({ error: "Write the message first" }); return; }
  if (body.length > MESSAGE_LIMITS.bodyMax) { res.status(400).json({ error: `Message is over ${MESSAGE_LIMITS.bodyMax} characters` }); return; }
  if (audience === "batch" && (!Number.isInteger(batchId) || (batchId as number) <= 0)) { res.status(400).json({ error: "Pick a batch" }); return; }

  const batchCond = audience === "batch" ? sql`AND e.batch_id = ${batchId}::int` : sql``;
  const students = rows(await db.execute(sql`
    SELECT DISTINCT s.id, s.full_name
    FROM coaching_enrollments e
    JOIN coaching_students s ON s.id = e.student_id
    JOIN coaching_batches bt ON bt.id = e.batch_id
    WHERE e.workspace_id = ${m.workspaceId}::int AND e.status = 'active' AND bt.archived_at IS NULL ${batchCond}
    ORDER BY s.full_name LIMIT ${BROADCAST_MAX + 1}`));
  if (students.length > BROADCAST_MAX) { res.status(400).json({ error: `Too many recipients (limit ${BROADCAST_MAX}). Send by batch instead.` }); return; }
  if (b.preview === true) {
    res.json({ recipients: students.length, sample: body.replace(/\{student\}/g, students[0]?.full_name ?? "Student") });
    return;
  }
  const runId = Date.now();
  let queued = 0, skipped = 0;
  for (const s of students) {
    const r = await enqueueMessage({
      workspaceId: m.workspaceId, studentId: s.id, template: MESSAGE_TEMPLATES.announcement,
      dedupeKey: `broadcast:${runId}:${s.id}`, bodyOverride: body.replace(/\{student\}/g, s.full_name),
    });
    if (r.id && !r.skipped) queued++; else skipped++;
  }
  res.json({ recipients: students.length, queued, skipped });
});

export default router;
