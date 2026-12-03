/**
 * Phase 6 — tests, marks and topic mastery.
 *
 * A test belongs to one batch (and optionally one syllabus topic), is marked out of `maxMarks`, and every enrolled
 * student gets at most one result row. Mastery for a topic is the average percentage of the results that carry that
 * topic; improvement compares the first half of a student's test series with the second half.
 *
 * Pure functions only: routes own the SQL.
 */

export const TEST_LIMITS = Object.freeze({
  titleMax: 80,
  maxMarksMax: 1000,
  noteMax: 300,
  fileUrlMax: 500,
  pageMax: 200,
  passPct: 40,
});

/**
 * BD-style grade from a percentage. Kept deliberately coarse: the console only needs banding, not GPA.
 */
export function gradeOf(pct) {
  if (!Number.isFinite(pct)) return "—";
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "A-";
  if (pct >= 50) return "B";
  if (pct >= TEST_LIMITS.passPct) return "C";
  if (pct >= 33) return "D";
  return "F";
}

/** Percentage of maxMarks, rounded to one decimal (0..100). `null` when the marks are not usable. */
export function percentOf(marks, maxMarks) {
  if (!Number.isFinite(marks) || !Number.isFinite(maxMarks) || maxMarks <= 0) return null;
  if (marks < 0 || marks > maxMarks) return null;
  return Math.round((marks / maxMarks) * 1000) / 10;
}

/** "YYYY-MM-DD" today check: a test date must be a real calendar day, not in the future. */
function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Validate a create-test form. Returns { ok:true, value } or { ok:false, errors }. */
export function validateTestInput(input, today) {
  const src = input && typeof input === "object" ? input : {};
  const errors = {};
  const title = typeof src.title === "string" ? src.title.trim().replace(/\s+/g, " ") : "";
  if (!title) errors.title = "Test name is required";
  else if (title.length > TEST_LIMITS.titleMax) errors.title = `Name max ${TEST_LIMITS.titleMax} characters`;

  const date = typeof src.testDate === "string" ? src.testDate.trim() : "";
  if (!isIsoDate(date)) errors.testDate = "Pick a date (YYYY-MM-DD)";
  else if (typeof today === "string" && date > today) errors.testDate = "Test date cannot be in the future";

  const maxMarks = Number(src.maxMarks);
  if (!Number.isInteger(maxMarks) || maxMarks < 1 || maxMarks > TEST_LIMITS.maxMarksMax) {
    errors.maxMarks = `Full marks must be a whole number 1..${TEST_LIMITS.maxMarksMax}`;
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      title, testDate: date, maxMarks,
      batchId: src.batchId === null || src.batchId === undefined ? null : Number(src.batchId),
      topicId: src.topicId === null || src.topicId === undefined || src.topicId === "" ? null : Number(src.topicId),
    },
  };
}

/**
 * Read one mark entry. `""`/null means "no result yet" (allowed: a student was absent from the test).
 * Returns { ok:true, value: number|null } | { ok:false, error }.
 */
export function parseMarks(raw, maxMarks) {
  if (raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "")) return { ok: true, value: null };
  const n = typeof raw === "number" ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n)) return { ok: false, error: "Marks must be a number" };
  if (n < 0) return { ok: false, error: "Marks cannot be negative" };
  if (n > maxMarks) return { ok: false, error: `Marks cannot be more than ${maxMarks}` };
  return { ok: true, value: Math.round(n * 100) / 100 };
}

/** Average of a percentage series, one decimal; null for an empty series. */
export function averagePct(series) {
  const nums = (Array.isArray(series) ? series : []).filter((n) => Number.isFinite(n));
  if (!nums.length) return null;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10;
}

/**
 * First-half vs second-half average of an ordinal series (oldest first). Needs at least 4 points to say anything;
 * fewer returns null so the console shows "need more tests" instead of a fake trend.
 */
export function improvementOf(series) {
  const nums = (Array.isArray(series) ? series : []).filter((n) => Number.isFinite(n));
  if (nums.length < 4) return null;
  const mid = Math.floor(nums.length / 2);
  const first = averagePct(nums.slice(0, mid));
  const last = averagePct(nums.slice(mid));
  if (first === null || last === null || first === 0) return null;
  const delta = Math.round((last - first) * 10) / 10;
  return { first, last, delta, pct: Math.round(((last - first) / first) * 1000) / 10, direction: delta > 0 ? "up" : delta < 0 ? "down" : "flat" };
}

/** Average mastery (0..100) of a list of result percentages; rounds to a whole percent. */
export function masteryOf(series) {
  const avg = averagePct(series);
  return avg === null ? null : Math.round(avg);
}

/** Pass/fail at the roadmap's 40% line (or a batch's own pass mark if it ever gets one). */
export function isPass(pct, passPct = TEST_LIMITS.passPct) {
  return Number.isFinite(pct) && pct >= passPct;
}
