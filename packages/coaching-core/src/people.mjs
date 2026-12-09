/**
 * Roll-ups for the People pages: batch → students, teacher → students, guardian → students.
 *
 * Pure on purpose. The API scopes every row to one workspace and hands the same student facts
 * (dues, absence %, test average) to these helpers, so a teacher page and the student cards
 * inside it cannot disagree.
 */

/** A student is flagged when they owe money or miss a quarter of their classes. */
export const PEOPLE_AT_RISK_ABSENCE_PCT = 25;

/** Digits with an optional leading +, separators and brackets dropped; null when unusable. */
export function normalizeGuardianPhone(raw) {
  if (typeof raw !== "string") return null;
  const compact = raw.trim().replace(/[\s()-]/g, "");
  return /^\+?\d{5,15}$/.test(compact) ? compact : null;
}

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function mean(list) {
  return list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : 0;
}

/** Counts and averages over a list of student rows shaped { dueBdt, absenceRatePct, testPct }. */
export function peopleRollup(students) {
  const list = Array.isArray(students) ? students.filter((s) => s && typeof s === "object") : [];
  const rated = list.filter((s) => typeof s.absenceRatePct === "number" && Number.isFinite(s.absenceRatePct));
  const tested = list.filter((s) => typeof s.testPct === "number" && Number.isFinite(s.testPct));
  return {
    students: list.length,
    dueBdt: list.reduce((n, s) => n + num(s.dueBdt), 0),
    dueStudents: list.filter((s) => num(s.dueBdt) > 0).length,
    avgAbsencePct: mean(rated.map((s) => s.absenceRatePct)),
    avgTestPct: tested.length ? mean(tested.map((s) => s.testPct)) : null,
    atRisk: list.filter((s) => num(s.dueBdt) > 0
      || (typeof s.absenceRatePct === "number" && s.absenceRatePct >= PEOPLE_AT_RISK_ABSENCE_PCT)).length,
  };
}

/** Teacher page: the roll-up above plus how many batches the teacher actually takes. */
export function teacherRollup(students, batches) {
  return { ...peopleRollup(students), batches: Array.isArray(batches) ? batches.length : 0 };
}

/** Guardian page: the roll-up above over the children linked to one phone. */
export function guardianRollup(students) {
  return peopleRollup(students);
}
