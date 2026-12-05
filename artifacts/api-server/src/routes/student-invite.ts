/**
 * routes/student-invite.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * One-time INVITE LINK flow for linking an Okass student record to a portal
 * login. This is the flow the teacher actually uses: they generate a link, hand
 * it over, the student opens it, types an email + password, and the account is
 * created and bound to that one student in a single transaction.
 *
 *   Staff (auth + students.enroll in their own workspace)
 *     POST   /portal/teacher/students/:studentId/invites        generate / regenerate
 *     GET    /portal/teacher/students/:studentId/invites        metadata only
 *     DELETE /portal/teacher/students/:studentId/invites/:id    revoke
 *
 *   Student (no session yet: the link IS the credential)
 *     GET  /portal/invites/:token             "is this link usable" — no student data
 *     POST /portal/invites/:token/claim       email + password + atomic bind
 *
 *   Signed in, wants to attach the invite to the account they already have
 *     POST /portal/invites/:token/claim-existing
 *
 * Anti-abuse: express-rate-limit on every public route, plus a per-ip failure
 * throttle so a dead link cannot be ground down, and a 404 that is identical
 * whether the token never existed or belongs to another centre.
 *
 * The typed redeem-code endpoint from earlier in this branch is untouched and
 * still lives in routes/student-link.ts; nothing here depends on it.
 */

import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth, getRequestUserId } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { clientIp } from "../lib/coaching-audit";
import {
  AttemptThrottle,
  resolveInvitePepper,
  normalizeInviteToken,
} from "../portal/student-invites";
import {
  InviteError,
  claimInvite,
  createInvite,
  listInvites,
  previewInvite,
  revokeInvite,
} from "../portal/student-invite-service";

const router = Router();

const claimThrottle = new AttemptThrottle({ maxFailures: 8, windowMs: 15 * 60 * 1000 });

const publicLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  keyGenerator: (req) => clientIp(req as Request) ?? "unknown",
  handler: (_req, res) => {
    res.status(429).json({
      error: "Too many attempts. Try again in a few minutes.",
      code: "RATE_LIMITED",
    });
  },
});

const inviteCreateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 40,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = getRequestUserId(req as Request);
    return userId ? `u:${userId}` : `ip:${clientIp(req as Request) ?? "unknown"}`;
  },
  handler: (_req, res) => {
    res.status(429).json({ error: "Too many invite requests.", code: "RATE_LIMITED" });
  },
});

function sendError(res: Response, error: unknown): void {
  if (error instanceof InviteError) {
    res.setHeader("Cache-Control", "no-store");
    res.status(error.status).json({ error: error.message, code: error.code.toUpperCase() });
    return;
  }
  // Message only: an error object can carry connection strings and bind
  // parameters, and this path must never log a token.
  console.error(
    "[student-invite] unhandled",
    error instanceof Error ? error.message : typeof error,
  );
  res.status(500).json({ error: "invite_unavailable", code: "INVITE_UNAVAILABLE" });
}

function pepperOrThrow(): string {
  const pepper = resolveInvitePepper();
  if (!pepper) throw new InviteError("invite_pepper_missing");
  return pepper;
}

function parseId(raw: unknown): number | null {
  const s = String(raw ?? "");
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

function param(req: Request, name: string): string {
  const raw = (req.params as Record<string, unknown>)[name];
  return Array.isArray(raw) ? String(raw[0] ?? "") : String(raw ?? "");
}

// ── Staff side ───────────────────────────────────────────────────────────────

async function requireStaff(req: Request, res: Response, write: boolean) {
  return requireCoachingPermission(req, res, "students.enroll", { write });
}

router.post(
  "/portal/teacher/students/:studentId/invites",
  requireAuth,
  inviteCreateLimiter,
  async (req, res) => {
    const studentId = parseId(param(req, "studentId"));
    if (!studentId) {
      res.status(400).json({ error: "Invalid student id", code: "BAD_STUDENT_ID" });
      return;
    }
    const m = await requireStaff(req, res, true);
    if (!m) return;
    try {
      const created = await createInvite({
        workspaceId: m.workspaceId,
        studentId,
        actorUserId: m.userId,
        ttlMinutes: (req.body as { ttlMinutes?: unknown } | undefined)?.ttlMinutes,
        pepper: pepperOrThrow(),
        ip: clientIp(req),
      });
      // The raw token is in this body exactly once, ever. No proxy, no browser
      // cache, no prefetch may keep a copy.
      res.setHeader("Cache-Control", "no-store, max-age=0");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.status(201).json(created);
    } catch (error) {
      sendError(res, error);
    }
  },
);

router.get("/portal/teacher/students/:studentId/invites", requireAuth, async (req, res) => {
  const studentId = parseId(param(req, "studentId"));
  if (!studentId) {
    res.status(400).json({ error: "Invalid student id", code: "BAD_STUDENT_ID" });
    return;
  }
  const m = await requireStaff(req, res, false);
  if (!m) return;
  try {
    const list = await listInvites({ workspaceId: m.workspaceId, studentId });
    res.setHeader("Cache-Control", "no-store");
    res.json(list);
  } catch (error) {
    sendError(res, error);
  }
});

router.delete(
  "/portal/teacher/students/:studentId/invites/:inviteId",
  requireAuth,
  async (req, res) => {
    const studentId = parseId(param(req, "studentId"));
    const inviteId = parseId(param(req, "inviteId"));
    if (!studentId || !inviteId) {
      res.status(400).json({ error: "Invalid id", code: "BAD_ID" });
      return;
    }
    const m = await requireStaff(req, res, true);
    if (!m) return;
    try {
      const out = await revokeInvite({
        workspaceId: m.workspaceId,
        studentId,
        inviteId,
        actorUserId: m.userId,
        ip: clientIp(req),
      });
      res.setHeader("Cache-Control", "no-store");
      res.json(out);
    } catch (error) {
      sendError(res, error);
    }
  },
);

// ── Public side (the link is the credential) ─────────────────────────────────

router.get("/portal/invites/:token", publicLimiter, async (req, res) => {
  try {
    const preview = await previewInvite({
      rawToken: param(req, "token"),
      pepper: pepperOrThrow(),
    });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.json(preview);
  } catch (error) {
    sendError(res, error);
  }
});

router.post("/portal/invites/:token/claim", publicLimiter, async (req, res) => {
  const rawToken = param(req, "token");
  const token = normalizeInviteToken(rawToken);
  if (!token) {
    res.status(404).json({
      error: "This invite link is not valid. Ask your teacher for a new one.",
      code: "INVITE_INVALID",
    });
    return;
  }
  const ip = clientIp(req) ?? "unknown";
  const gate = claimThrottle.check(ip);
  if (gate.blocked) {
    const minutes = Math.max(1, Math.ceil(gate.retryAfterMs / 60000));
    res.status(429).json({
      error: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      code: "ATTEMPTS_THROTTLED",
      retryAfterSeconds: Math.ceil(gate.retryAfterMs / 1000),
    });
    return;
  }

  const body = (req.body ?? {}) as { email?: unknown; password?: unknown };
  try {
    const claimed = await claimInvite({
      rawToken: token,
      pepper: pepperOrThrow(),
      email: body.email,
      password: body.password,
      ip: clientIp(req),
    });
    claimThrottle.recordSuccess(ip);
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json({
      linked: true,
      // Sign in through the normal /auth/login with the email just used.
      email: body.email,
      created: claimed.created,
    });
  } catch (error) {
    if (error instanceof InviteError) {
      if (error.code !== "invite_pepper_missing" && error.code !== "invites_unavailable") {
        claimThrottle.recordFailure(ip);
      }
    }
    sendError(res, error);
  }
});

/**
 * Attach an invite to the account the caller is already signed in as. Never
 * creates an account and never accepts an email from the body, so an attacker
 * cannot use it to move someone else's invite onto their own account: they
 * would have to know the token, and the bind still fails when either side is
 * already linked.
 */
router.post("/portal/invites/:token/claim-existing", requireAuth, publicLimiter, async (req, res) => {
  const userId = getRequestUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized", code: "NO_TOKEN" });
    return;
  }
  try {
    const claimed = await claimInvite({
      rawToken: param(req, "token"),
      pepper: pepperOrThrow(),
      existingUserId: userId,
      ip: clientIp(req),
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ linked: true, created: claimed.created });
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
