// Presence report rules (Phase 3B). Pure functions: no DB, no clock.
import { addDays, isIsoDate } from "./syllabus.mjs";
import { daysBetween } from "./dates.mjs";

export const REPORT_LIMITS = Object.freeze({
  /** Longest date range one report may cover (inclusive days). */
  maxRangeDays: 92,
  defaultDays: 30,
  /** A student is "repeatedly late / absent" at this many marks inside the range. */
  repeatLateMin: 3,
  repeatAbsentMin: 3,
  /** Low attendance is only flagged once there are enough marked classes to mean something. */
  lowAttendancePct: 75,
  lowAttendanceMinClasses: 4,
  /** Response caps (the API sets `truncated` when it cuts a list). */
  absentRowsMax: 1000,
  studentsMax: 500,
});

/**
 * Resolve ?from=&to= into a valid inclusive range. Missing `to` = today, missing `from` = the last 30 days.
 * Rejects bad dates, from > to, a future `to` and ranges longer than 92 days.
 * Returns { ok: true, from, to, days } or { ok: false, error }.
 */
export function resolveRange(q, today) {
  const rawTo = q?.to ?? today;
  const to = rawTo;
  if (typeof to !== "string" || !isIsoDate(to)) return { ok: false, error: "Invalid end date (use YYYY-MM-DD)" };
  if (to > today) return { ok: false, error: "End date cannot be in the future" };
  const rawFrom = q?.from ?? addDays(to, -(REPORT_LIMITS.defaultDays - 1));
  const from = rawFrom;
  if (typeof from !== "string" || !isIsoDate(from)) return { ok: false, error: "Invalid start date (use YYYY-MM-DD)" };
  if (from > to) return { ok: false, error: "Start date is after the end date" };
  const days = daysBetween(from, to) + 1;
  if (days > REPORT_LIMITS.maxRangeDays) return { ok: false, error: `Pick at most ${REPORT_LIMITS.maxRangeDays} days` };
  return { ok: true, from, to, days };
}

/**
 * Per-student numbers from raw counts. `marked` = present + absent + late; unmarked classes count for nothing.
 * attendancePct counts late as attended (the student came). null when nothing was marked.
 */
export function studentPerformance({ present = 0, absent = 0, late = 0, minutesLateTotal = 0 } = {}) {
  const marked = present + absent + late;
  const attendancePct = marked ? Math.round(((present + late) * 100) / marked) : null;
  const avgMinutesLate = late ? Math.round(minutesLateTotal / late) : null;
  const flags = {
    repeatLate: late >= REPORT_LIMITS.repeatLateMin,
    repeatAbsent: absent >= REPORT_LIMITS.repeatAbsentMin,
    lowAttendance: marked >= REPORT_LIMITS.lowAttendanceMinClasses && attendancePct !== null && attendancePct < REPORT_LIMITS.lowAttendancePct,
  };
  return { present, absent, late, marked, attendancePct, avgMinutesLate, flags };
}

export function needsAttention(p) {
  return p.flags.repeatLate || p.flags.repeatAbsent || p.flags.lowAttendance;
}

/** Students needing attention first, then lowest attendance first (nothing marked last), then name. */
export function sortPerformance(rows) {
  return [...rows].sort((a, b) =>
    Number(needsAttention(b)) - Number(needsAttention(a))
    || (a.attendancePct ?? 101) - (b.attendancePct ?? 101)
    || a.fullName.localeCompare(b.fullName)
    || a.studentId - b.studentId);
}

/** Totals for the summary strip from per-student counts. */
export function reportTotals(rows, classesTaken) {
  const t = { classesTaken, marks: 0, present: 0, absent: 0, late: 0, attendancePct: null };
  for (const r of rows) { t.present += r.present; t.absent += r.absent; t.late += r.late; }
  t.marks = t.present + t.absent + t.late;
  t.attendancePct = t.marks ? Math.round(((t.present + t.late) * 100) / t.marks) : null;
  return t;
}

/**
 * Group absent/late rows ({ date, batchId, ... }) into one entry per (date, batch), newest date first, names A-Z.
 * Input rows: { date, batchId, batchName, studentId, fullName, nickname, status: "absent"|"late", minutesLate }.
 */
export function groupAbsences(rows) {
  const map = new Map();
  for (const r of rows) {
    const key = `${r.date}|${r.batchId}`;
    let g = map.get(key);
    if (!g) { g = { date: r.date, batchId: r.batchId, batchName: r.batchName, absent: [], late: [] }; map.set(key, g); }
    const who = { studentId: r.studentId, fullName: r.fullName, nickname: r.nickname ?? null };
    if (r.status === "absent") g.absent.push(who);
    else if (r.status === "late") g.late.push({ ...who, minutesLate: r.minutesLate ?? null });
  }
  const byName = (x, y) => x.fullName.localeCompare(y.fullName) || x.studentId - y.studentId;
  const out = [...map.values()];
  for (const g of out) { g.absent.sort(byName); g.late.sort(byName); }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.batchName.localeCompare(b.batchName) || a.batchId - b.batchId);
}
