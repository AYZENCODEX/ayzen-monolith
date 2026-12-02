// Attendance domain rules (Phase 3A). Pure functions: no DB, no clock.

export const ATTENDANCE_STATUSES = Object.freeze(["present", "absent", "late"]);
export const ALERT_KINDS = Object.freeze(["absent", "late"]);
export const ALERT_STATUSES = Object.freeze(["pending", "sent", "cancelled"]);

export const ATTENDANCE_LIMITS = Object.freeze({
  minutesLateMin: 1,
  minutesLateMax: 180,
  recordsMax: 500,
  /** Attendance can be taken / corrected for today and this many days back. */
  backfillDays: 30,
});

function wholeNumber(raw) {
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : NaN;
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return NaN;
}

/**
 * Validate a bulk save: [{ studentId, status, minutesLate? }].
 * "late" needs minutesLate 1..180; present/absent ignore it (stored as null). A student may appear once.
 * Returns { ok: true, value: [{ studentId, status, minutesLate|null }] } or { ok: false, errors: [{ index, message }] }.
 */
export function validateAttendanceRecords(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return { ok: false, errors: [{ index: -1, message: "Send at least one record" }] };
  if (raw.length > ATTENDANCE_LIMITS.recordsMax) {
    return { ok: false, errors: [{ index: -1, message: `Max ${ATTENDANCE_LIMITS.recordsMax} records at a time` }] };
  }
  const errors = [];
  const value = [];
  const seen = new Set();
  raw.forEach((r, index) => {
    const src = r && typeof r === "object" ? r : {};
    const studentId = wholeNumber(src.studentId);
    if (!Number.isInteger(studentId) || studentId < 1) { errors.push({ index, message: "Invalid student" }); return; }
    if (seen.has(studentId)) { errors.push({ index, message: "Student listed twice" }); return; }
    seen.add(studentId);
    if (!ATTENDANCE_STATUSES.includes(src.status)) { errors.push({ index, message: "Status must be present, absent or late" }); return; }
    let minutesLate = null;
    if (src.status === "late") {
      minutesLate = wholeNumber(src.minutesLate);
      if (!Number.isInteger(minutesLate) || minutesLate < ATTENDANCE_LIMITS.minutesLateMin || minutesLate > ATTENDANCE_LIMITS.minutesLateMax) {
        errors.push({ index, message: `Minutes late must be ${ATTENDANCE_LIMITS.minutesLateMin} to ${ATTENDANCE_LIMITS.minutesLateMax}` });
        return;
      }
    }
    value.push({ studentId, status: src.status, minutesLate });
  });
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

/** Counts for a roster; `status` null/undefined = not marked yet. */
export function summarizeAttendance(rows) {
  const s = { total: rows.length, present: 0, absent: 0, late: 0, unmarked: 0 };
  for (const r of rows) {
    if (r.status === "present" || r.status === "absent" || r.status === "late") s[r.status]++;
    else s.unmarked++;
  }
  return s;
}

/**
 * What to do with the guardian alert queue when a student's mark changes from `prev` to `next`
 * (prev null = first mark). Returns { enqueue: kind|null, cancel: kind|null }.
 *  - absent/late     -> enqueue that kind (idempotent)
 *  - kind changes    -> cancel the old pending alert, enqueue the new one
 *  - present         -> cancel any pending alert of the old kind
 * Alerts already sent are never recalled: the API only cancels rows that are still pending.
 */
export function planAlerts(prev, next) {
  const kind = (s) => (s === "absent" || s === "late" ? s : null);
  const p = kind(prev);
  const n = kind(next);
  return { enqueue: n, cancel: p && p !== n ? p : null };
}

/** True when a save would not change anything (same status and minutes). */
export function sameMark(a, b) {
  if (!a || !b) return false;
  return a.status === b.status && (a.minutesLate ?? null) === (b.minutesLate ?? null);
}
