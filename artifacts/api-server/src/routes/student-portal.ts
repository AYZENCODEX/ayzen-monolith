/**
 * routes/student-portal.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Okass coaching portal API.
 *
 * Threat model: a logged-in student account is the attacker. Everything they
 * can reach must be derived from their own session, and nothing else.
 *
 * Rules this file follows, on purpose, so a reviewer can check them in seconds:
 *   1. Student routes are `/portal/student/*` and contain NO id parameters at
 *      all. The student record is resolved from `req.user.id` through
 *      `coaching_students.portal_user_id`. There is no body/query field a client
 *      can set to name another student.
 *   2. Teacher notes are filtered to `visibility = 'student'` in SQL and again
 *      in `toStudentVisibleNotes`. Private notes never leave the server.
 *   3. The only routes that accept a student id are the teacher/office routes,
 *      and those resolve the caller's *own* coaching workspace through
 *      `requireCoachingPermission` and pass that workspace into every query.
 *      A platform `requireAdmin` role is NOT enough: it is not a tenant bound.
 *   4. A user with no linked student record gets 403 `no_student_record`, not an
 *      empty dashboard and not a broader view.
 */

import { Router, type Request, type Response } from "express";
import { requireAuth, getRequestUserId } from "../middlewares/auth";
import { requireCoachingPermission } from "../lib/coaching-access";
import { writeAudit, clientIp } from "../lib/coaching-audit";
import { PortalAccessError } from "../portal/portal-authz";
import { assertStudentSurfaceRole, StudentAppError } from "../portal/student-app";
import {
  buildOverview,
  createTeacherNote,
  findStudentForUser,
  linkStudentToUser,
  listAttendance,
  listInvoices,
  listStudentNotes,
  listStudentsForTeacher,
  listSyllabus,
  listTests,
  studentExists,
  userExists,
  type StudentIdentity,
} from "../portal/portal-service";

const router = Router();

function sendError(res: Response, error: unknown): void {
  if (error instanceof PortalAccessError) {
    res.status(error.status).json({ error: error.code, code: error.code.toUpperCase() });
    return;
  }
  console.error("[student-portal] unhandled", error);
  res.status(500).json({ error: "portal_unavailable", code: "PORTAL_UNAVAILABLE" });
}

/**
 * Resolves the caller's own student record or answers 401/403 and returns null.
 * This is the ONLY way a student id enters a student-facing handler.
 */
async function requireOwnStudent(req: Request, res: Response): Promise<StudentIdentity | null> {
  const userId = getRequestUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized", code: "NO_TOKEN" });
    return null;
  }
  // Same role gate as the /student app router: a staff login (admin, dev,
  // moderator, team_leader) must use the audited console, even if the account
  // happens to be linked to a student record. Without this the older reads
  // would answer a staff session with a student's data.
  try {
    assertStudentSurfaceRole(req.user?.role);
  } catch (error) {
    const code = error instanceof StudentAppError ? error.code.toUpperCase() : "ROLE_UNRESOLVED";
    res.status(403).json({ error: code.toLowerCase(), code });
    return null;
  }
  const identity = await findStudentForUser(userId);
  if (!identity) {
    res.status(403).json({
      error: "no_student_record",
      code: "NO_STUDENT_RECORD",
      solution: "This account is not linked to an Okass student record. Ask the coaching office to link it.",
    });
    return null;
  }
  return identity;
}

// ── Student-facing reads (self-scoped, no ids in the URL) ────────────────────

router.get("/portal/student/me", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json(identity);
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/overview", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json(await buildOverview(identity));
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/attendance", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    const limit = Number.parseInt(String(req.query.limit ?? "120"), 10);
    res.json({ records: await listAttendance(identity.studentId, Number.isFinite(limit) ? limit : 120) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/tests", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json({ tests: await listTests(identity.studentId) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/syllabus", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json({ syllabus: await listSyllabus(identity.studentId) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/notes", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json({ notes: await listStudentNotes(identity.studentId) });
  } catch (error) {
    sendError(res, error);
  }
});

router.get("/portal/student/invoices", requireAuth, async (req, res) => {
  try {
    const identity = await requireOwnStudent(req, res);
    if (!identity) return;
    res.json({ invoices: await listInvoices(identity.studentId) });
  } catch (error) {
    sendError(res, error);
  }
});

// ── Teacher / office side (tenant-scoped; the only place a student id is read) ─
//
// These four legacy routes used to sit behind `requireAdmin`, which is a
// *platform* role check, and their service calls matched rows on the bare
// student id. So an AYZEN admin token could list every coaching centre's
// students in one call, write a student-visible note onto any centre's student,
// and rebind or revoke any centre's portal access — with no workspace in the
// query and no audit row. They now resolve the caller's own coaching workspace
// through `requireCoachingPermission` and pass that workspace into every
// statement, so a foreign id is simply "not found".

router.get("/portal/teacher/students", requireAuth, async (req, res) => {
  try {
    const m = await requireCoachingPermission(req, res, "students.view");
    if (!m) return;
    res.json({ students: await listStudentsForTeacher(m.workspaceId) });
  } catch (error) {
    sendError(res, error);
  }
});

router.post("/portal/teacher/students/:studentId/notes", requireAuth, async (req, res) => {
  try {
    const studentId = Number.parseInt(String(req.params.studentId), 10);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      res.status(400).json({ error: "invalid_student", code: "INVALID_STUDENT" });
      return;
    }
    const m = await requireCoachingPermission(req, res, "notes.manage", { write: true });
    if (!m) return;
    const { title, body, subject, visibility } = req.body ?? {};
    if (typeof title !== "string" || title.trim().length === 0 || title.length > 200) {
      res.status(400).json({ error: "invalid_title", code: "INVALID_TITLE" });
      return;
    }
    if (typeof body !== "string" || body.trim().length === 0 || body.length > 4000) {
      res.status(400).json({ error: "invalid_body", code: "INVALID_BODY" });
      return;
    }
    const vis = visibility === "student" ? "student" : "private";
    if (!(await studentExists(studentId, m.workspaceId))) {
      res.status(404).json({ error: "student_not_found", code: "STUDENT_NOT_FOUND" });
      return;
    }
    const created = await createTeacherNote({
      workspaceId: m.workspaceId,
      studentId,
      teacherUserId: m.userId,
      subject: typeof subject === "string" && subject.trim() ? subject.trim().slice(0, 120) : null,
      title: title.trim(),
      body: body.trim(),
      visibility: vis,
    });
    await writeAudit({
      workspaceId: m.workspaceId, actorUserId: m.userId, action: "note.created",
      entity: "coaching_note", entityId: created.id,
      meta: { studentId, source: "portal" }, ip: clientIp(req),
    });
    res.status(201).json(created);
  } catch (error) {
    sendError(res, error);
  }
});

/** POST /portal/teacher/students/:studentId/link { userId } — give a student
 *  account access to its own portal (or move it to another account). */
router.post("/portal/teacher/students/:studentId/link", requireAuth, async (req, res) => {
  try {
    const studentId = Number.parseInt(String(req.params.studentId), 10);
    const userId = Number.parseInt(String(req.body?.userId ?? ""), 10);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      res.status(400).json({ error: "invalid_student", code: "INVALID_STUDENT" });
      return;
    }
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: "invalid_user", code: "INVALID_USER" });
      return;
    }
    const m = await requireCoachingPermission(req, res, "students.enroll", { write: true });
    if (!m) return;
    if (!(await studentExists(studentId, m.workspaceId))) {
      res.status(404).json({ error: "student_not_found", code: "STUDENT_NOT_FOUND" });
      return;
    }
    if (!(await userExists(userId))) {
      res.status(404).json({ error: "user_not_found", code: "USER_NOT_FOUND" });
      return;
    }
    const linked = await linkStudentToUser(studentId, userId, m.workspaceId);
    if (!linked) {
      res.status(404).json({ error: "student_not_found", code: "STUDENT_NOT_FOUND" });
      return;
    }
    await writeAudit({
      workspaceId: m.workspaceId, actorUserId: m.userId, action: "student.portal_linked",
      entity: "coaching_student", entityId: studentId, meta: { userId }, ip: clientIp(req),
    });
    res.json({ ok: true, ...linked });
  } catch (error) {
    // The one-row-per-account index is the guard here; report it as a conflict.
    if ((error as { code?: string })?.code === "23505") {
      res.status(409).json({ error: "account_already_linked", code: "ACCOUNT_ALREADY_LINKED" });
      return;
    }
    sendError(res, error);
  }
});

/** DELETE /portal/teacher/students/:studentId/link — revoke portal access. */
router.delete("/portal/teacher/students/:studentId/link", requireAuth, async (req, res) => {
  try {
    const studentId = Number.parseInt(String(req.params.studentId), 10);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      res.status(400).json({ error: "invalid_student", code: "INVALID_STUDENT" });
      return;
    }
    const m = await requireCoachingPermission(req, res, "students.enroll", { write: true });
    if (!m) return;
    const linked = await linkStudentToUser(studentId, null, m.workspaceId);
    if (!linked) {
      res.status(404).json({ error: "student_not_found", code: "STUDENT_NOT_FOUND" });
      return;
    }
    await writeAudit({
      workspaceId: m.workspaceId, actorUserId: m.userId, action: "student.portal_unlinked",
      entity: "coaching_student", entityId: studentId, meta: {}, ip: clientIp(req),
    });
    res.json({ ok: true, ...linked });
  } catch (error) {
    sendError(res, error);
  }
});

export default router;
