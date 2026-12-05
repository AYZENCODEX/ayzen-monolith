/**
 * routes/student-link.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Redeem-code linking between an Okass student record and a portal login.
 *
 * Two sides:
 *   Student  POST /portal/student/redeem         (authenticated, self only)
 *            GET  /portal/student/link-status    (authenticated, self only)
 *   Staff    POST   /portal/teacher/students/:studentId/link-code
 *            GET    /portal/teacher/students/:studentId/link-codes
 *            DELETE /portal/teacher/students/:studentId/link-codes/:codeId
 *
 * Staff routes are scoped by the caller's coaching workspace + the
 * `students.enroll` permission (owner and assistant both hold it), so a teacher
 * cannot mint a code for another coaching centre's student. The existing admin
 * direct-link routes in student-portal.ts are untouched.
 *
 * Anti-abuse on redeem: an express-rate-limit window per account (and ip when
 * unauthenticated) plus a failure throttle per account+ip. A wrong code always
 * answers the same shape; nothing about the student is returned until the
 * binding actually happened.
 */

import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { requireAuth, getRequestUserId } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { clientIp } from "../lib/coaching-audit";
import { findStudentForUser } from "../portal/portal-service";
import { AttemptThrottle, resolveLinkCodePepper } from "../portal/link-codes";
import {
  LinkCodeError,
  createLinkCode,
  listLinkCodes,
  redeemLinkCode,
  revokeLinkCode,
} from "../portal/link-code-service";

const router = Router();

const redeemThrottle = new AttemptThrottle({ maxFailures: 5, windowMs: 15 * 60 * 1000 });

const redeemLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const userId = getRequestUserId(req as Request);
    return userId ? `u:${userId}` : `ip:${clientIp(req as Request) ?? "unknown"}`;
  },
  handler: (_req, res) => {
    res.status(429).json({
      error: "Too many attempts. Try again in a few minutes.",
      code: "RATE_LIMITED",
    });
  },
});

function throttleKey(req: Request, userId: number): string {
  return `${userId}:${clientIp(req) ?? "unknown"}`;
}

function sendError(res: Response, error: unknown): void {
  if (error instanceof LinkCodeError) {
    res.status(error.status).json({ error: error.message, code: error.code.toUpperCase() });
    return;
  }
  console.error("[student-link] unhandled", error instanceof Error ? error.message : error);
  res.status(500).json({ error: "link_unavailable", code: "LINK_UNAVAILABLE" });
}

function pepperOrThrow(): string {
  const pepper = resolveLinkCodePepper();
  if (!pepper) throw new LinkCodeError("link_code_pepper_missing");
  return pepper;
}

function parseStudentId(raw: unknown): number | null {
  const s = String(raw ?? "");
  if (!/^\d{1,9}$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

// ── Student side ─────────────────────────────────────────────────────────────

/**
 * Only says whether THIS account is linked. No student name, code, batch or any
 * other record detail is disclosed while unlinked, so an unauthenticated guess
 * of a student id tells an attacker nothing.
 */
router.get("/portal/student/link-status", requireAuth, async (req, res) => {
  const userId = getRequestUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized", code: "NO_TOKEN" }); return; }
  try {
    const identity = await findStudentForUser(userId);
    res.json({
      linked: !!identity,
      studentCode: identity?.studentCode ?? null,
      fullName: identity?.fullName ?? null,
    });
  } catch (error) {
    sendError(res, error);
  }
});

router.post("/portal/student/redeem", requireAuth, redeemLimiter, async (req, res) => {
  const userId = getRequestUserId(req);
  if (!userId) { res.status(401).json({ error: "Unauthorized", code: "NO_TOKEN" }); return; }

  const key = throttleKey(req, userId);
  const gate = redeemThrottle.check(key);
  if (gate.blocked) {
    const minutes = Math.max(1, Math.ceil(gate.retryAfterMs / 60000));
    res.status(429).json({
      error: `Too many incorrect codes. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      code: "ATTEMPTS_THROTTLED",
      retryAfterSeconds: Math.ceil(gate.retryAfterMs / 1000),
    });
    return;
  }

  try {
    const pepper = pepperOrThrow();
    const redeemed = await redeemLinkCode({
      userId,
      rawCode: (req.body as { code?: unknown } | undefined)?.code,
      pepper,
      ip: clientIp(req),
    });
    redeemThrottle.recordSuccess(key);
    // Identity is read back through the same resolver every portal read uses,
    // so the response can never contain a different student's row.
    const identity = await findStudentForUser(userId);
    res.json({
      linked: true,
      student: identity
        ? { studentCode: identity.studentCode, fullName: identity.fullName, batchName: identity.batchName }
        : null,
      codeId: redeemed.codeId,
    });
  } catch (error) {
    if (error instanceof LinkCodeError) {
      if (error.code !== "link_code_pepper_missing" && error.code !== "link_codes_unavailable") {
        redeemThrottle.recordFailure(key);
      }
      sendError(res, error);
      return;
    }
    sendError(res, error);
  }
});

// ── Staff side ───────────────────────────────────────────────────────────────

async function requireStaff(req: Request, res: Response, write: boolean) {
  return requireCoachingPermission(req, res, "students.enroll", { write });
}

router.post("/portal/teacher/students/:studentId/link-code", requireAuth, async (req, res) => {
  const studentId = parseStudentId(req.params.studentId);
  if (!studentId) { res.status(400).json({ error: "Invalid student id", code: "BAD_STUDENT_ID" }); return; }
  const m = await requireStaff(req, res, true);
  if (!m) return;
  try {
    const created = await createLinkCode({
      workspaceId: m.workspaceId,
      studentId,
      actorUserId: m.userId,
      ttlMinutes: (req.body as { ttlMinutes?: unknown } | undefined)?.ttlMinutes,
      pepper: pepperOrThrow(),
      ip: clientIp(req),
    });
    // Cache-Control: never let a proxy or browser cache the one-time code.
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json(created);
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/teacher/students/:studentId/link-codes", requireAuth, async (req, res) => {
  const studentId = parseStudentId(req.params.studentId);
  if (!studentId) { res.status(400).json({ error: "Invalid student id", code: "BAD_STUDENT_ID" }); return; }
  const m = await requireStaff(req, res, false);
  if (!m) return;
  try {
    const list = await listLinkCodes({ workspaceId: m.workspaceId, studentId });
    res.setHeader("Cache-Control", "no-store");
    res.json(list);
  } catch (error) {
    sendError(res, error);
  }
});

router.delete("/portal/teacher/students/:studentId/link-codes/:codeId", requireAuth, async (req, res) => {
  const studentId = parseStudentId(req.params.studentId);
  const codeId = parseStudentId(req.params.codeId);
  if (!studentId || !codeId) { res.status(400).json({ error: "Invalid id", code: "BAD_ID" }); return; }
  const m = await requireStaff(req, res, true);
  if (!m) return;
  try {
    const out = await revokeLinkCode({
      workspaceId: m.workspaceId,
      studentId,
      codeId,
      actorUserId: m.userId,
      ip: clientIp(req),
    });
    res.json(out);
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
