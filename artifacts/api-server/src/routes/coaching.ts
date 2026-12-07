import { Router } from "express";
import { z } from "zod";
import { db, coachingWorkspacesTable, coachingMembersTable } from "@workspace/db";
import { navForRole, okasPlanQuote } from "@ayzen/coaching-core";
import { requireAuth, getRequestUser } from "../middlewares/auth";
import { loadMembership } from "../lib/coaching-access";
import { loadWorkspacePlans } from "../lib/coaching-plans";

const router = Router();

// GET /api/coaching/plans — the price list. Same loader as the subscription screen, so they can never disagree.
router.get("/coaching/plans", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req);
  const m = auth ? await loadMembership(auth.userId) : null;
  const plans = await loadWorkspacePlans(m?.workspaceId ?? 0);
  res.json({ plans: plans.map((p) => ({ ...p, quote: okasPlanQuote(p, 0) })), overagePerStudentBdt: 20 });
});

// GET /api/coaching/me — my workspace, role and the sidebar I am allowed to see
router.get("/coaching/me", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req);
  if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }
  const m = await loadMembership(auth.userId);
  if (!m) { res.status(404).json({ error: "No coaching workspace", needsSetup: true }); return; }
  res.json({
    workspace: { id: m.workspaceId, name: m.name, planKey: m.planKey, status: m.status },
    role: m.role,
    nav: navForRole(m.role),
  });
});

const createSchema = z.object({ name: z.string().trim().min(1).max(120) });

// POST /api/coaching/workspace — create my workspace (idempotent: one per owner)
router.post("/coaching/workspace", requireAuth, async (req, res): Promise<void> => {
  const auth = getRequestUser(req);
  if (!auth) { res.status(401).json({ error: "Unauthorized" }); return; }
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid name" }); return; }

  const existing = await loadMembership(auth.userId);
  if (existing) { res.json({ workspace: { id: existing.workspaceId, name: existing.name }, created: false }); return; }

  const created = await db.transaction(async (tx) => {
    const [ws] = await tx
      .insert(coachingWorkspacesTable)
      .values({ ownerUserId: auth.userId, name: parsed.data.name })
      .onConflictDoNothing()
      .returning();
    if (!ws) return null;
    await tx.insert(coachingMembersTable).values({ workspaceId: ws.id, userId: auth.userId, role: "owner" }).onConflictDoNothing();
    return ws;
  });

  if (!created) {
    const again = await loadMembership(auth.userId);
    res.json({ workspace: again ? { id: again.workspaceId, name: again.name } : null, created: false });
    return;
  }
  res.status(201).json({ workspace: { id: created.id, name: created.name }, created: true });
});

export default router;
