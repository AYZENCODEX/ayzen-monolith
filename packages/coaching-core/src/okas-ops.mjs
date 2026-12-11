/**
 * Pure operations behind the batch/student console: quick-view numbers, batch
 * merge planning, student migration and the absence/backup request lifecycle.
 *
 * Everything here is deterministic and side-effect free so the API can plan a
 * destructive-looking action (merge, migrate) and refuse it before touching a
 * single row, and so the UI shows the same numbers the server will enforce.
 */

/* ------------------------------------------------------------------ stats */

function pct(part, whole) {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

/**
 * Quick-view numbers for one student in one batch.
 * `attendance` counts sessions the student was expected at.
 * `tests` is [{ marks, total }] for graded tests only.
 */
export function quickView({ attendance = {}, tests = [], dueBdt = 0, paidBdt = 0 } = {}) {
  const present = Number(attendance.present ?? 0);
  const absent = Number(attendance.absent ?? 0);
  const late = Number(attendance.late ?? 0);
  const expected = Number(attendance.expected ?? present + absent + late);

  const graded = tests.filter((t) => t && t.marks != null && Number(t.total) > 0);
  const marks = graded.reduce((sum, t) => sum + Number(t.marks), 0);
  const totals = graded.reduce((sum, t) => sum + Number(t.total), 0);

  const due = Math.max(0, Number(dueBdt) || 0);
  const paid = Math.max(0, Number(paidBdt) || 0);

  return {
    sessionsExpected: expected,
    present,
    absent,
    late,
    absenceRatePct: pct(absent, expected),
    attendanceRatePct: pct(present + late, expected),
    testsCounted: graded.length,
    testPerformancePct: totals > 0 ? Math.round((marks / totals) * 1000) / 10 : null,
    payment: {
      dueBdt: due,
      paidBdt: paid,
      state: due > 0 ? "due" : paid > 0 ? "paid" : "none",
    },
  };
}

/* ------------------------------------------------------------------ merge */

/**
 * Plan moving every active enrollment of `sourceStudents` into the target batch.
 * A student already active in the target is not moved twice: their source seat is
 * simply closed, which is the only safe non-destructive reading of "merge".
 */
export function planBatchMerge({
  targetCapacity,
  targetActive = 0,
  targetStudentIds = [],
  sourceStudents = [],
} = {}) {
  const inTarget = new Set(targetStudentIds.map(Number));
  const moves = [];
  const alreadyEnrolled = [];

  for (const s of sourceStudents) {
    const studentId = Number(s.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) continue;
    const row = { studentId, feeOverride: s.feeOverride ?? null };
    if (inTarget.has(studentId)) alreadyEnrolled.push(row);
    else moves.push(row);
  }

  const capacity = Number.isInteger(targetCapacity) ? targetCapacity : null;
  const active = Number(targetActive) || 0;
  const seatsLeft = capacity == null ? null : Math.max(0, capacity - active);
  const fits = seatsLeft == null ? true : moves.length <= seatsLeft;

  return {
    ok: fits,
    moves,
    alreadyEnrolled,
    seatsNeeded: moves.length,
    seatsLeft,
    overflow: fits ? 0 : moves.length - seatsLeft,
  };
}

/** Guard for "move one student from batch A to batch B". */
export function planStudentMigration({ targetCapacity, targetActive = 0, alreadyInTarget = false } = {}) {
  if (alreadyInTarget) return { ok: false, reason: "already_enrolled" };
  const capacity = Number.isInteger(targetCapacity) ? targetCapacity : null;
  const active = Number(targetActive) || 0;
  if (capacity != null && active >= capacity) return { ok: false, reason: "full" };
  return { ok: true, reason: null };
}

/* --------------------------------------------------------------- requests */

export const ABSENCE_REQUEST_STATUSES = Object.freeze(["pending", "approved", "rejected", "cancelled"]);

const REQUEST_TRANSITIONS = Object.freeze({
  pending: Object.freeze(["approved", "rejected", "cancelled"]),
  approved: Object.freeze([]),
  rejected: Object.freeze([]),
  cancelled: Object.freeze([]),
});

export function canTransitionAbsenceRequest(from, to) {
  const allowed = REQUEST_TRANSITIONS[String(from)];
  return Array.isArray(allowed) && allowed.includes(String(to));
}

export const BACKUP_CLASS_STATUSES = Object.freeze(["pending", "scheduled", "declined", "cancelled", "completed"]);

const BACKUP_TRANSITIONS = Object.freeze({
  pending: Object.freeze(["scheduled", "declined", "cancelled"]),
  scheduled: Object.freeze(["completed", "cancelled"]),
  declined: Object.freeze([]),
  cancelled: Object.freeze([]),
  completed: Object.freeze([]),
});

export function canTransitionBackupRequest(from, to) {
  const allowed = BACKUP_TRANSITIONS[String(from)];
  return Array.isArray(allowed) && allowed.includes(String(to));
}

/**
 * Why a specific class session may NOT be attached to a backup request. A backup request is a student's ask
 * ("I missed Tuesday 5pm, give me another slot"); pointing it at a session from another workspace, another batch,
 * a cancelled class, a past date or a different slot would silently hand the student someone else's class.
 * Returns [] when the session is a legal target; the first code is the reason to report.
 */
export function backupScheduleProblems({ request, session, todayIso }) {
  const problems = [];
  if (!session) return ["session_not_found"];
  const reqWorkspace = Number(request?.workspaceId);
  const reqBatch = request?.batchId === null || request?.batchId === undefined ? null : Number(request.batchId);
  const sessionWorkspace = Number(session.workspaceId);
  const sessionBatch = session.batchId === null || session.batchId === undefined ? null : Number(session.batchId);

  if (!Number.isInteger(reqWorkspace) || sessionWorkspace !== reqWorkspace) problems.push("session_workspace_mismatch");
  if (reqBatch !== null && sessionBatch !== reqBatch) problems.push("session_batch_mismatch");
  if (String(session.status ?? "") === "cancelled") problems.push("session_cancelled");

  const day = String(session.sessionDate ?? "").slice(0, 10);
  const today = String(todayIso ?? "").slice(0, 10);
  if (!ISO_DATE.test(day)) problems.push("session_date_invalid");
  else if (ISO_DATE.test(today) && day < today) problems.push("session_in_past");

  const preferred = String(request?.preferredDate ?? "").slice(0, 10);
  // Only a readable session date can be compared to the asked-for one; an unparseable date is already
  // reported as invalid above and must not also be called a mismatch.
  if (ISO_DATE.test(day) && ISO_DATE.test(preferred) && day !== preferred) problems.push("session_date_mismatch");

  // The slot the student asked for must be the slot of the class being attached (batch start time, HH:MM).
  const wanted = String(request?.preferredTime ?? "").trim();
  const slot = String(session.slotTime ?? "").trim();
  if (/^\d{2}:\d{2}$/.test(wanted) && slot && wanted.slice(0, 5) !== slot.slice(0, 5)) problems.push("session_slot_mismatch");

  return problems;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateAbsenceRequest(input) {
  const errors = {};
  const fromDate = String(input?.fromDate ?? "").slice(0, 10);
  const toDate = String(input?.toDate ?? fromDate).slice(0, 10);
  const reason = String(input?.reason ?? "").trim();

  if (!ISO_DATE.test(fromDate)) errors.fromDate = "Pick a start date.";
  if (!ISO_DATE.test(toDate)) errors.toDate = "Pick an end date.";
  if (!errors.fromDate && !errors.toDate && toDate < fromDate) errors.toDate = "End date cannot be before start date.";
  if (reason.length < 3) errors.reason = "Say why (at least 3 characters).";
  if (reason.length > 500) errors.reason = "Keep the reason under 500 characters.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { fromDate, toDate, reason } };
}

export function validateBackupRequest(input) {
  const errors = {};
  const missedDate = String(input?.missedDate ?? "").slice(0, 10);
  const preferredDate = String(input?.preferredDate ?? "").slice(0, 10);
  const preferredTime = String(input?.preferredTime ?? "").trim();
  const reason = String(input?.reason ?? "").trim();

  if (!ISO_DATE.test(missedDate)) errors.missedDate = "Pick the class date you missed.";
  if (!ISO_DATE.test(preferredDate)) errors.preferredDate = "Pick the date you want instead.";
  if (!/^\d{2}:\d{2}$/.test(preferredTime)) errors.preferredTime = "Pick a time.";
  if (reason.length > 500) errors.reason = "Keep the note under 500 characters.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { missedDate, preferredDate, preferredTime, reason } };
}

/* -------------------------------------------------------------- heatmap */

/**
 * Bucket dated attendance events into a GitHub-style grid.
 * `days` is how many days back from `todayIso` to cover. Cells are keyed by date
 * so the UI can lay them out by week without doing date math twice.
 */
export function attendanceHeatmap({ todayIso, days = 120, events = [] } = {}) {
  const today = new Date(`${String(todayIso).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(today.getTime())) return { startIso: null, endIso: null, cells: [], max: 0 };

  const span = Math.max(1, Math.min(730, Number(days) || 120));
  const counts = new Map();
  for (const e of events) {
    const date = String(e?.date ?? "").slice(0, 10);
    if (!ISO_DATE.test(date)) continue;
    const key = `${date}|${e.status ?? "present"}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const cells = [];
  let max = 0;
  for (let i = span - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const present = counts.get(`${iso}|present`) ?? 0;
    const absent = counts.get(`${iso}|absent`) ?? 0;
    const late = counts.get(`${iso}|late`) ?? 0;
    const total = present + absent + late;
    max = Math.max(max, total);
    cells.push({ date: iso, present, absent, late, total, status: total === 0 ? "none" : absent > 0 ? "absent" : late > 0 ? "late" : "present" });
  }

  return { startIso: cells[0]?.date ?? null, endIso: cells[cells.length - 1]?.date ?? null, cells, max };
}
