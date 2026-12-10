import { Router } from "express";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  db,
  nextaApprovalsTable,
  nextaLeadsTable,
  nextaNotificationsTable,
  nextaPeopleTable,
  nextaPowLogsTable,
  nextaSalaryRulesTable,
  nextaSettingsTable,
  nextaTasksTable,
  nextaWorkspacesTable,
} from "@workspace/db";
import {
  DAILY_MSG_TARGET,
  DEFAULT_SALARY_RULE,
  DEFAULT_TARGET_POINTS,
  MAX_INTERNS_PER_MANAGER,
  applyDecision,
  can,
  canTaskTransition,
  canTransition,
  canReviewRole,
  chainFor,
  checkDecide,
  computeSalary,
  creatableRoles,
  dhakaDay,
  dhakaMonth,
  expectationProgress,
  isInternRole,
  isPowRole,
  kindAllowed,
  landingPathFor,
  navFor,
  portalOf,
  validatePowLog,
  validateSalaryRule,
} from "@ayzen/nexta-core";
import type { Role } from "@ayzen/nexta-core";
import { requireAuth, getRequestUser } from "../middlewares/auth";

/**
 * Nexta (module #10) — people ops.
 *
 * Every number that decides money or permission lives in @ayzen/nexta-core:
 * this router only persists, scopes to the caller's workspace and refuses the
 * moves the core says are illegal (a lead can never skip a stage, an intern can
 * never approve his own task, a CFO cannot sign his own campaign request).
 */
const router = Router();

type Actor = { userId: number };

async function loadWorkspace(userId: number): Promise<number> {
  const [existing] = await db
    .select({ id: nextaWorkspacesTable.id })
    .from(nextaWorkspacesTable)
    .where(eq(nextaWorkspacesTable.ownerUserId, userId))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await db
    .insert(nextaWorkspacesTable)
    .values({ name: "AYZEN", ownerUserId: userId })
    .returning({ id: nextaWorkspacesTable.id });
  await db.insert(nextaSettingsTable).values({ workspaceId: created.id }).onConflictDoNothing();
  return created.id;
}

async function loadActor(workspaceId: number, actor: Actor) {
  const [person] = await db
    .select()
    .from(nextaPeopleTable)
    .where(and(eq(nextaPeopleTable.workspaceId, workspaceId), eq(nextaPeopleTable.userId, actor.userId)))
    .limit(1);
  return person ?? null;
}

function deny(res: import("express").Response, code: number, error: string): void {
  res.status(code).json({ error });
}

/**
 * Drop one inbox row for a person. Best effort on purpose: a notification is a
 * convenience, so a failed insert must never roll back or 500 the real action
 * (an approval decision, a review) that triggered it.
 */
async function notify(
  workspaceId: number,
  personId: number | null | undefined,
  entry: { kind: string; title: string; body?: string | null; href?: string | null },
): Promise<void> {
  if (!personId) return;
  try {
    await db.insert(nextaNotificationsTable).values({
      workspaceId,
      personId,
      kind: entry.kind,
      title: entry.title,
      body: entry.body ?? null,
      href: entry.href ?? null,
    });
  } catch {
    /* a missed notification is not a failed action */
  }
}

const personInput = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional(),
  phone: z.string().max(40).optional(),
  role: z.string().min(2).max(30),
  pool: z.enum(["marketing", "community", "support", "it"]).optional(),
  managerId: z.number().int().positive().nullable().optional(),
  telegramHandle: z.string().max(64).optional(),
});

const leadInput = z.object({
  name: z.string().min(1).max(160),
  company: z.string().max(160).optional(),
  phone: z.string().max(40).optional(),
  ownerId: z.number().int().positive().optional(),
  source: z.string().max(40).optional(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const taskInput = z.object({
  title: z.string().min(2).max(200),
  brief: z.string().max(4000).optional(),
  kind: z.enum(["outreach", "engagement", "post", "campaign", "custom"]).optional(),
  assigneeId: z.number().int().positive().nullable().optional(),
  reviewerId: z.number().int().positive().nullable().optional(),
  target: z.number().int().min(1).max(10_000).optional(),
  dueDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

// ── bootstrap ───────────────────────────────────────────────────────────────
router.get("/nexta/me", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req);
  if (!auth) return deny(res, 401, "unauthorized");
  const workspaceId = await loadWorkspace(auth.userId);
  const person = await loadActor(workspaceId, { userId: auth.userId });
  const role = (person?.role as Role | undefined) ?? "ceo";
  res.json({
    workspace: { id: workspaceId, name: "AYZEN", module: "nexta", order: 10 },
    person: person ? { id: person.id, name: person.name, role: person.role, pool: person.pool } : null,
    role,
    portal: portalOf(role),
    landing: landingPathFor(role),
    nav: navFor(role),
    limits: { maxInternsPerManager: MAX_INTERNS_PER_MANAGER, dailyMsgTarget: DAILY_MSG_TARGET, defaultTargetPoints: DEFAULT_TARGET_POINTS },
  });
});

// ── people + hierarchy ──────────────────────────────────────────────────────
router.get("/nexta/people", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const portal = typeof req.query.portal === "string" ? req.query.portal : null;
  const rows = await db
    .select()
    .from(nextaPeopleTable)
    .where(eq(nextaPeopleTable.workspaceId, workspaceId))
    .orderBy(desc(nextaPeopleTable.createdAt));
  const people = portal ? rows.filter((p) => portalOf(p.role) === portal) : rows;
  res.json({ people, count: people.length });
});

router.post("/nexta/people", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  const actorRole: Role = (actor?.role as Role | undefined) ?? "ceo";
  if (!can(actorRole, "user:create")) return deny(res, 403, "you cannot create people");
  const parsed = personInput.safeParse(req.body);
  if (!parsed.success) return deny(res, 400, parsed.error.issues[0]?.message ?? "invalid person");
  const input = parsed.data;
  if (!creatableRoles(actorRole).includes(input.role as Role) && actorRole !== "ceo") {
    return deny(res, 403, `a ${actorRole} cannot create a ${input.role}`);
  }
  if (input.managerId) {
    const [manager] = await db
      .select()
      .from(nextaPeopleTable)
      .where(and(eq(nextaPeopleTable.workspaceId, workspaceId), eq(nextaPeopleTable.id, input.managerId)))
      .limit(1);
    if (!manager) return deny(res, 400, "manager not found");
    if (isInternRole(input.role)) {
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(nextaPeopleTable)
        .where(and(eq(nextaPeopleTable.workspaceId, workspaceId), eq(nextaPeopleTable.managerId, manager.id)));
      if (n >= MAX_INTERNS_PER_MANAGER) return deny(res, 409, `a manager carries at most ${MAX_INTERNS_PER_MANAGER} interns`);
    }
  }
  const [row] = await db
    .insert(nextaPeopleTable)
    .values({
      workspaceId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      role: input.role,
      pool: input.pool,
      managerId: input.managerId ?? null,
      telegramHandle: input.telegramHandle,
      joinedDay: dhakaDay(),
      userId: null,
    })
    .returning();
  res.status(201).json({ person: row });
});

router.get("/nexta/hierarchy", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const rows = await db.select().from(nextaPeopleTable).where(eq(nextaPeopleTable.workspaceId, workspaceId));
  type Node = { id: number; name: string; role: string; pool: string | null; status: string; children: Node[] };
  const nodes = new Map<number, Node & { managerId: number | null }>(
    rows.map((p) => [p.id, { id: p.id, name: p.name, role: p.role, pool: p.pool, status: p.status, children: [], managerId: p.managerId }]),
  );
  const roots: Node[] = [];
  for (const node of nodes.values()) {
    const parent = node.managerId ? nodes.get(node.managerId) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const depthOf = (node: Node, depth = 0): number => (node.children.length ? Math.max(...node.children.map((c) => depthOf(c, depth + 1))) : depth);
  res.json({ roots, depth: roots.length ? Math.max(...roots.map((r) => depthOf(r))) : 0, total: rows.length });
});

// ── leads (dot pipeline) ────────────────────────────────────────────────────
router.get("/nexta/leads", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const day = typeof req.query.day === "string" ? req.query.day : null;
  const ownerId = typeof req.query.ownerId === "string" ? Number(req.query.ownerId) : null;
  const filters = [eq(nextaLeadsTable.workspaceId, workspaceId)];
  if (day) filters.push(eq(nextaLeadsTable.day, day));
  if (ownerId && Number.isFinite(ownerId)) filters.push(eq(nextaLeadsTable.ownerId, ownerId));
  const rows = await db.select().from(nextaLeadsTable).where(and(...filters)).orderBy(desc(nextaLeadsTable.updatedAt)).limit(500);
  res.json({ leads: rows, pipeline: pipelineOf(rows) });
});

function pipelineOf(rows: Array<{ status: string; plan: string | null }>) {
  const byStatus: Record<string, number> = {};
  let dots = 0;
  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    dots += DOT_OF(r.status, r.plan);
  }
  const sold = byStatus.sold ?? 0;
  return { total: rows.length, dots, sold, byStatus, conversionPct: rows.length ? Math.round((sold / rows.length) * 100) : 0 };
}

function DOT_OF(status: string, plan: string | null): number {
  const base: Record<string, number> = {
    new: 0, assigned: 0, messaged: 1, replied: 2, interested: 3, convinced: 4, sold: 5,
    no_seen: -1, no_reply: -2, not_interested: -2, spam: -4, dnc: -2,
  };
  const planBonus = status === "sold" && plan === "6m" ? 2 : 0;
  return (base[status] ?? 0) + planBonus;
}

router.post("/nexta/leads", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const parsed = leadInput.safeParse(req.body);
  if (!parsed.success) return deny(res, 400, parsed.error.issues[0]?.message ?? "invalid lead");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!can((actor?.role as Role | undefined) ?? "ceo", "lead:create")) return deny(res, 403, "you cannot create leads");
  const [row] = await db
    .insert(nextaLeadsTable)
    .values({
      workspaceId,
      ownerId: parsed.data.ownerId ?? actor?.id ?? 0,
      name: parsed.data.name,
      company: parsed.data.company,
      phone: parsed.data.phone,
      source: parsed.data.source ?? "manual",
      day: parsed.data.day ?? dhakaDay(),
      status: "new",
    })
    .returning();
  res.status(201).json({ lead: row });
});

router.post("/nexta/leads/:id/status", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const id = Number(req.params.id);
  const body = z.object({ status: z.string(), plan: z.enum(["1m", "6m"]).optional(), note: z.string().max(2000).optional() }).safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid status");
  const [lead] = await db
    .select()
    .from(nextaLeadsTable)
    .where(and(eq(nextaLeadsTable.workspaceId, workspaceId), eq(nextaLeadsTable.id, id)))
    .limit(1);
  if (!lead) return deny(res, 404, "lead not found");
  if (!canTransition(lead.status as never, body.data.status as never)) {
    return deny(res, 409, `a lead cannot go from ${lead.status} to ${body.data.status}`);
  }
  if (body.data.status === "sold" && !body.data.plan) return deny(res, 400, "a sold lead needs a plan");
  const [row] = await db
    .update(nextaLeadsTable)
    .set({ status: body.data.status, plan: body.data.plan ?? lead.plan, note: body.data.note ?? lead.note, updatedAt: new Date() })
    .where(eq(nextaLeadsTable.id, id))
    .returning();
  res.json({ lead: row });
});

// ── tasks ───────────────────────────────────────────────────────────────────
router.get("/nexta/tasks", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const status = typeof req.query.status === "string" ? req.query.status : null;
  const filters = [eq(nextaTasksTable.workspaceId, workspaceId)];
  if (status) filters.push(eq(nextaTasksTable.status, status));
  const rows = await db.select().from(nextaTasksTable).where(and(...filters)).orderBy(desc(nextaTasksTable.createdAt)).limit(500);
  res.json({ tasks: rows, open: rows.filter((t) => !["approved", "rejected"].includes(t.status)).length });
});

router.post("/nexta/tasks", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const parsed = taskInput.safeParse(req.body);
  if (!parsed.success) return deny(res, 400, parsed.error.issues[0]?.message ?? "invalid task");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!can((actor?.role as Role | undefined) ?? "ceo", "task:assign")) return deny(res, 403, "you cannot assign tasks");
  const [row] = await db
    .insert(nextaTasksTable)
    .values({
      workspaceId,
      title: parsed.data.title,
      brief: parsed.data.brief,
      kind: parsed.data.kind ?? "custom",
      assigneeId: parsed.data.assigneeId ?? null,
      reviewerId: parsed.data.reviewerId ?? actor?.id ?? null,
      target: parsed.data.target ?? 1,
      dueDay: parsed.data.dueDay,
      status: parsed.data.assigneeId ? "claimed" : "open",
    })
    .returning();
  await notify(workspaceId, row.assigneeId, {
    kind: "task",
    title: `New task: ${row.title}`,
    body: row.dueDay ? `due ${row.dueDay}` : "no due day",
    href: "/nexta/tasks",
  });
  res.status(201).json({ task: row });
});

router.post("/nexta/tasks/:id/move", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const id = Number(req.params.id);
  const body = z.object({ status: z.string(), done: z.number().int().min(0).optional(), evidence: z.string().max(4000).optional() }).safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid move");
  const [task] = await db
    .select()
    .from(nextaTasksTable)
    .where(and(eq(nextaTasksTable.workspaceId, workspaceId), eq(nextaTasksTable.id, id)))
    .limit(1);
  if (!task) return deny(res, 404, "task not found");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  const isAssignee = actor ? actor.id === task.assigneeId : false;
  const isReviewer = actor ? actor.id === task.reviewerId : false;
  const actorKind = isReviewer ? "reviewer" : isAssignee ? "assignee" : "system";
  if (!canTaskTransition(task.status as never, body.data.status as never, actorKind)) {
    return deny(res, 403, `${actorKind} cannot move ${task.status} to ${body.data.status}`);
  }
  const nextDone = body.data.done ?? task.done;
  if (body.data.status === "approved" && nextDone < task.target) return deny(res, 409, "the target is not met yet");
  const [row] = await db
    .update(nextaTasksTable)
    .set({
      status: body.data.status,
      done: Math.max(0, Math.min(nextDone, task.target)),
      evidence: body.data.evidence ?? task.evidence,
      updatedAt: new Date(),
    })
    .where(eq(nextaTasksTable.id, id))
    .returning();
  res.json({ task: row });
});

// ── proof of work ───────────────────────────────────────────────────────────
router.get("/nexta/pow", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const day = typeof req.query.day === "string" ? req.query.day : dhakaDay();
  const personId = typeof req.query.personId === "string" ? Number(req.query.personId) : null;
  const filters = [eq(nextaPowLogsTable.workspaceId, workspaceId), eq(nextaPowLogsTable.day, day)];
  if (personId && Number.isFinite(personId)) filters.push(eq(nextaPowLogsTable.personId, personId));
  const logs = await db.select().from(nextaPowLogsTable).where(and(...filters)).orderBy(desc(nextaPowLogsTable.createdAt));
  const people = await db
    .select({ id: nextaPeopleTable.id, name: nextaPeopleTable.name, role: nextaPeopleTable.role })
    .from(nextaPeopleTable)
    .where(eq(nextaPeopleTable.workspaceId, workspaceId));
  const progress = people
    .filter((p) => isPowRole(p.role))
    .map((p) => ({
      person: p,
      items: expectationProgress(
        p.role,
        logs.filter((l) => l.personId === p.id).map((l) => ({ kind: l.kind, units: l.units, status: l.status })),
      ),
    }));
  res.json({ day, logs, progress });
});

router.post("/nexta/pow", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const body = z.object({ personId: z.number().int().positive(), kind: z.string(), units: z.number().int().min(1).max(50).optional(), note: z.string().max(2000).optional(), link: z.string().max(500).optional(), day: z.string().optional() }).safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid log");
  const [person] = await db
    .select()
    .from(nextaPeopleTable)
    .where(and(eq(nextaPeopleTable.workspaceId, workspaceId), eq(nextaPeopleTable.id, body.data.personId)))
    .limit(1);
  if (!person) return deny(res, 404, "person not found");
  if (!kindAllowed(person.role, body.data.kind)) return deny(res, 409, `a ${person.role} cannot log ${body.data.kind}`);
  const check = validatePowLog({ kind: body.data.kind, units: body.data.units ?? 1, note: body.data.note, link: body.data.link });
  if (check) return deny(res, 400, check);
  const [row] = await db
    .insert(nextaPowLogsTable)
    .values({
      workspaceId,
      personId: person.id,
      kind: body.data.kind,
      units: body.data.units ?? 1,
      note: body.data.note,
      link: body.data.link,
      day: body.data.day ?? dhakaDay(),
      status: "logged",
    })
    .returning();
  res.status(201).json({ log: row });
});

router.post("/nexta/pow/:id/review", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const id = Number(req.params.id);
  const body = z.object({ decision: z.enum(["reviewed", "rejected"]), note: z.string().max(1000).optional() }).safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid review");
  const [log] = await db
    .select()
    .from(nextaPowLogsTable)
    .where(and(eq(nextaPowLogsTable.workspaceId, workspaceId), eq(nextaPowLogsTable.id, id)))
    .limit(1);
  if (!log) return deny(res, 404, "log not found");
  if (log.status !== "logged") return deny(res, 409, "already reviewed");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) return deny(res, 403, "no person record");
  const [subject] = await db.select().from(nextaPeopleTable).where(eq(nextaPeopleTable.id, log.personId)).limit(1);
  if (!subject) return deny(res, 404, "person not found");
  if (subject.id === actor.id) return deny(res, 403, "you cannot review your own log");
  if (!canReviewRole(actor.role as Role, subject.role as Role)) return deny(res, 403, `a ${actor.role} cannot review a ${subject.role}`);
  const [row] = await db
    .update(nextaPowLogsTable)
    .set({ status: body.data.decision, reviewerId: actor.id, reviewNote: body.data.note })
    .where(eq(nextaPowLogsTable.id, id))
    .returning();
  await notify(workspaceId, log.personId, {
    kind: "pow",
    title: `Proof of work ${body.data.decision}`,
    body: body.data.note ?? `${actor.name} reviewed your ${log.kind} log`,
    href: "/nexta/pow",
  });
  res.json({ log: row });
});

// ── approvals ───────────────────────────────────────────────────────────────
router.get("/nexta/approvals", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const rows = await db
    .select()
    .from(nextaApprovalsTable)
    .where(eq(nextaApprovalsTable.workspaceId, workspaceId))
    .orderBy(desc(nextaApprovalsTable.createdAt))
    .limit(200);
  res.json({
    approvals: rows.map((a) => ({ ...a, chain: chainFor(a.kind as never) })),
    pending: rows.filter((a) => a.status === "pending").length,
  });
});

router.post("/nexta/approvals", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const body = z
    .object({
      kind: z.enum(["campaign", "finance", "custom", "community_health"]),
      title: z.string().min(3).max(200),
      summary: z.string().max(2000).optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
    })
    .safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid request");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) return deny(res, 403, "no person record");
  const [row] = await db
    .insert(nextaApprovalsTable)
    .values({
      workspaceId,
      kind: body.data.kind,
      title: body.data.title,
      summary: body.data.summary,
      payload: body.data.payload ?? {},
      requesterId: actor.id,
      status: "pending",
      currentStep: 1,
      events: [{ at: new Date().toISOString(), by: actor.id, action: "requested" }],
    })
    .returning();
  res.status(201).json({ approval: { ...row, chain: chainFor(row.kind as never) } });
});

router.post("/nexta/approvals/:id/decide", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const id = Number(req.params.id);
  const body = z.object({ decision: z.enum(["approved", "rejected"]), note: z.string().max(1000).optional() }).safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid decision");
  const [row] = await db
    .select()
    .from(nextaApprovalsTable)
    .where(and(eq(nextaApprovalsTable.workspaceId, workspaceId), eq(nextaApprovalsTable.id, id)))
    .limit(1);
  if (!row) return deny(res, 404, "approval not found");
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) return deny(res, 403, "no person record");
  const chain = chainFor(row.kind as never);
  const verdict = checkDecide(
    { status: row.status as never, requesterId: String(row.requesterId) },
    chain[row.currentStep - 1],
    { id: String(actor.id), role: actor.role as never },
  );
  if (verdict !== "ok") return deny(res, 403, verdict);
  const next = applyDecision(chain.length, row.currentStep, body.data.decision);
  const [updated] = await db
    .update(nextaApprovalsTable)
    .set({
      status: next.status,
      currentStep: next.currentStep,
      events: [...(row.events ?? []), { at: new Date().toISOString(), by: actor.id, action: body.data.decision, note: body.data.note, step: row.currentStep }],
      updatedAt: new Date(),
    })
    .where(eq(nextaApprovalsTable.id, id))
    .returning();
  // Only the requester is told: the next approver in the chain is whoever holds
  // the role, and that is a lookup the inbox does not need to grow into a fan-out.
  await notify(workspaceId, row.requesterId, {
    kind: "approval",
    title: `${row.title} ${body.data.decision}`,
    body: body.data.decision === "approved" && next.status === "pending" ? `moved to step ${next.currentStep} of ${chain.length}` : body.data.note ?? undefined,
    href: "/nexta/approvals",
  });
  res.json({ approval: { ...updated, chain } });
});

// ── salary ──────────────────────────────────────────────────────────────────
router.get("/nexta/salary", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const month = typeof req.query.month === "string" ? req.query.month : dhakaMonth();
  const rules = await db.select().from(nextaSalaryRulesTable).where(and(eq(nextaSalaryRulesTable.workspaceId, workspaceId), eq(nextaSalaryRulesTable.month, month)));
  const people = await db.select().from(nextaPeopleTable).where(eq(nextaPeopleTable.workspaceId, workspaceId));
  const [{ dots }] = await db
    .select({ dots: sql<number>`coalesce(sum(case status when 'sold' then 5 else 0 end), 0)::int` })
    .from(nextaLeadsTable)
    .where(and(eq(nextaLeadsTable.workspaceId, workspaceId), sql`${nextaLeadsTable.day} LIKE ${`${month}%`}`));
  const rows = people
    .filter((p) => isInternRole(p.role))
    .map((p) => {
      const rule = rules.find((r) => r.role === p.role) ?? DEFAULT_SALARY_RULE;
      return { person: { id: p.id, name: p.name, role: p.role }, rule, salary: computeSalary(rule as never, Math.round(dots / Math.max(1, people.length))) };
    });
  res.json({ month, rows, rules });
});

router.post("/nexta/salary/rules", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!can((actor?.role as Role | undefined) ?? "ceo", "salary:prepare")) return deny(res, 403, "you cannot prepare salary");
  const body = z
    .object({
      role: z.string().min(2).max(30),
      month: z.string().regex(/^\d{4}-\d{2}$/),
      targetPoints: z.number().int().min(1).max(500),
      pointValue: z.number().int().min(0).max(100_000),
      baseAmount: z.number().int().min(0).max(10_000_000),
      poolBudgetBdt: z.number().int().min(0).nullable().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid rule");
  const problem = validateSalaryRule?.(body.data as never);
  if (problem) return deny(res, 400, problem);
  const [row] = await db
    .insert(nextaSalaryRulesTable)
    .values({ workspaceId, ...body.data, poolBudgetBdt: body.data.poolBudgetBdt ?? null })
    .onConflictDoUpdate({
      target: [nextaSalaryRulesTable.workspaceId, nextaSalaryRulesTable.role, nextaSalaryRulesTable.month],
      set: { targetPoints: body.data.targetPoints, pointValue: body.data.pointValue, baseAmount: body.data.baseAmount, poolBudgetBdt: body.data.poolBudgetBdt ?? null },
    })
    .returning();
  res.json({ rule: row });
});

// ── inbox ───────────────────────────────────────────────────────────────────
router.get("/nexta/notifications", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) {
    res.json({ notifications: [], unread: 0 });
    return;
  }
  const unreadOnly = req.query.unread === "1";
  const filters = [eq(nextaNotificationsTable.workspaceId, workspaceId), eq(nextaNotificationsTable.personId, actor.id)];
  if (unreadOnly) filters.push(isNull(nextaNotificationsTable.readAt));
  const rows = await db
    .select()
    .from(nextaNotificationsTable)
    .where(and(...filters))
    .orderBy(desc(nextaNotificationsTable.createdAt))
    .limit(50);
  const [unreadCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(nextaNotificationsTable)
    .where(
      and(
        eq(nextaNotificationsTable.workspaceId, workspaceId),
        eq(nextaNotificationsTable.personId, actor.id),
        isNull(nextaNotificationsTable.readAt),
      ),
    );
  res.json({ notifications: rows, unread: unreadCount.n });
});

router.post("/nexta/notifications/:id/read", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) return deny(res, 403, "no person record");
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return deny(res, 400, "invalid notification");
  // The person_id filter is the authorisation: you can only read your own inbox.
  const [row] = await db
    .update(nextaNotificationsTable)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(nextaNotificationsTable.workspaceId, workspaceId),
        eq(nextaNotificationsTable.personId, actor.id),
        eq(nextaNotificationsTable.id, id),
      ),
    )
    .returning();
  if (!row) return deny(res, 404, "notification not found");
  res.json({ notification: row });
});

router.post("/nexta/notifications/read-all", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!actor) return deny(res, 403, "no person record");
  const rows = await db
    .update(nextaNotificationsTable)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(nextaNotificationsTable.workspaceId, workspaceId),
        eq(nextaNotificationsTable.personId, actor.id),
        isNull(nextaNotificationsTable.readAt),
      ),
    )
    .returning({ id: nextaNotificationsTable.id });
  res.json({ marked: rows.length });
});

// ── analytics + settings ────────────────────────────────────────────────────
router.get("/nexta/analytics", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const [peopleCount] = await db.select({ n: sql<number>`count(*)::int` }).from(nextaPeopleTable).where(eq(nextaPeopleTable.workspaceId, workspaceId));
  const [leadCount] = await db.select({ n: sql<number>`count(*)::int` }).from(nextaLeadsTable).where(eq(nextaLeadsTable.workspaceId, workspaceId));
  const [soldCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(nextaLeadsTable)
    .where(and(eq(nextaLeadsTable.workspaceId, workspaceId), eq(nextaLeadsTable.status, "sold")));
  const daily = await db
    .select({ day: nextaLeadsTable.day, leads: sql<number>`count(*)::int`, sold: sql<number>`count(*) filter (where status = 'sold')::int` })
    .from(nextaLeadsTable)
    .where(eq(nextaLeadsTable.workspaceId, workspaceId))
    .groupBy(nextaLeadsTable.day)
    .orderBy(desc(nextaLeadsTable.day))
    .limit(14);
  res.json({ people: peopleCount.n, leads: leadCount.n, sold: soldCount.n, daily });
});

router.get("/nexta/settings", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const [row] = await db.select().from(nextaSettingsTable).where(eq(nextaSettingsTable.workspaceId, workspaceId)).limit(1);
  res.json({ settings: row ?? null });
});

router.patch("/nexta/settings", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req)!;
  const workspaceId = await loadWorkspace(auth.userId);
  const actor = await loadActor(workspaceId, { userId: auth.userId });
  if (!can((actor?.role as Role | undefined) ?? "ceo", "settings:edit")) return deny(res, 403, "you cannot change settings");
  const body = z
    .object({
      defaultTargetPoints: z.number().int().min(1).max(500).optional(),
      dailyMsgTarget: z.number().int().min(1).max(500).optional(),
      maxInternsPerManager: z.number().int().min(1).max(50).optional(),
      timezone: z.string().max(60).optional(),
      powReviewRequired: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!body.success) return deny(res, 400, "invalid settings");
  const [row] = await db
    .update(nextaSettingsTable)
    .set({ ...body.data, updatedAt: new Date() })
    .where(eq(nextaSettingsTable.workspaceId, workspaceId))
    .returning();
  res.json({ settings: row });
});

export default router;
