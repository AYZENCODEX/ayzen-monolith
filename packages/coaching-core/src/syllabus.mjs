// Syllabus domain rules (Phase 2): topics, class dates, daily target, progress vs schedule.
// Pure functions: no DB, no network, no clock (callers pass `today`). The API routes and the
// React screens both import these, so each rule lives in exactly one place.

import { WEEK_DAYS } from "./batch.mjs";

export const TOPIC_STATUSES = Object.freeze(["pending", "in_progress", "done"]);
export const SESSION_STATUSES = Object.freeze(["planned", "held", "cancelled"]);

export const TOPIC_LIMITS = Object.freeze({
  titleMax: 160,
  plannedClassesMax: 60,
  topicsPerBatchMax: 200,
  bulkLinesMax: 100,
  noteMax: 500,
});

/** Pace bands, as percent of the scheduled syllabus. */
export const PACE_BAND_PCT = 5;

const clean = (s) => String(s).replace(/\s+/g, " ").trim();
const DAY_MS = 86_400_000;
const UTC_DAY_TO_KEY = Object.freeze(["sun", "mon", "tue", "wed", "thu", "fri", "sat"]);

// ---------------------------------------------------------------- dates (YYYY-MM-DD, no time zones)

/** Strict calendar-date check: "2026-02-30" is NOT valid. */
export function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function assertDate(value, label = "date") {
  if (!isIsoDate(value)) throw new RangeError(`${label} must be YYYY-MM-DD: ${value}`);
}

export function addDays(iso, n) {
  assertDate(iso);
  return new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * DAY_MS).toISOString().slice(0, 10);
}

/** "2026-12-02" -> "wed" */
export function weekdayOf(iso) {
  assertDate(iso);
  return UTC_DAY_TO_KEY[new Date(`${iso}T00:00:00Z`).getUTCDay()];
}

export function isClassDay(classDays, iso) {
  return classDays.includes(weekdayOf(iso));
}

/** Today's date in Bangladesh (UTC+6, no daylight saving). Pass `now` in tests. */
export function todayInDhaka(now = new Date()) {
  return new Date(now.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);
}

const SCAN_CAP_DAYS = 3660;

/** First class day on or after `fromIso`; null when the batch has no valid class days. */
export function nextClassDate(classDays, fromIso) {
  assertDate(fromIso, "fromIso");
  const days = classDays.filter((d) => WEEK_DAYS.includes(d));
  if (days.length === 0) return null;
  let cur = fromIso;
  for (let i = 0; i < 7; i++, cur = addDays(cur, 1)) if (days.includes(weekdayOf(cur))) return cur;
  return null;
}

/** Class days from `fromIso` to `toIso`, both inclusive (empty when to < from). */
export function classDatesBetween(classDays, fromIso, toIso) {
  assertDate(fromIso, "fromIso");
  assertDate(toIso, "toIso");
  const out = [];
  let cur = fromIso;
  for (let i = 0; cur <= toIso; i++, cur = addDays(cur, 1)) {
    if (i > SCAN_CAP_DAYS) throw new RangeError("date range too long");
    if (classDays.includes(weekdayOf(cur))) out.push(cur);
  }
  return out;
}

/** The date of the n-th class (1-based) on or after `startIso`; null if it cannot be found. */
export function nthClassDate(classDays, startIso, n) {
  assertDate(startIso, "startIso");
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  const days = classDays.filter((d) => WEEK_DAYS.includes(d));
  if (days.length === 0) return null;
  let cur = startIso;
  let seen = 0;
  for (let i = 0; i <= SCAN_CAP_DAYS; i++, cur = addDays(cur, 1)) {
    if (days.includes(weekdayOf(cur)) && ++seen === n) return cur;
  }
  return null;
}

// ---------------------------------------------------------------- topic validation

function wholeNumber(raw) {
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : NaN;
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return NaN;
}

/**
 * Validate one topic. `plannedClasses` defaults to 1, `status` to "pending", `plannedStart` to null.
 * Returns { ok: true, value } or { ok: false, errors: { field: message } }.
 */
export function validateTopicInput(input) {
  const errors = {};
  const src = input && typeof input === "object" ? input : {};

  let title = "";
  if (typeof src.title !== "string" || !clean(src.title)) errors.title = "Topic title is required";
  else {
    title = clean(src.title);
    if (title.length > TOPIC_LIMITS.titleMax) errors.title = `Title max ${TOPIC_LIMITS.titleMax} characters`;
  }

  let plannedClasses = 1;
  if (src.plannedClasses !== undefined && src.plannedClasses !== null && src.plannedClasses !== "") {
    plannedClasses = wholeNumber(src.plannedClasses);
    if (!Number.isInteger(plannedClasses) || plannedClasses < 1 || plannedClasses > TOPIC_LIMITS.plannedClassesMax) {
      errors.plannedClasses = `Planned classes must be a whole number from 1 to ${TOPIC_LIMITS.plannedClassesMax}`;
    }
  }

  let plannedStart = null;
  if (src.plannedStart !== undefined && src.plannedStart !== null && src.plannedStart !== "") {
    if (!isIsoDate(src.plannedStart)) errors.plannedStart = "Planned start must be a valid date (YYYY-MM-DD)";
    else plannedStart = src.plannedStart;
  }

  const status = src.status === undefined ? "pending" : src.status;
  if (!TOPIC_STATUSES.includes(status)) errors.status = "Status must be pending, in_progress or done";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { title, plannedClasses, plannedStart, status } };
}

/** Optional note on a class session (max 500 chars, empty -> null). */
export function validateNote(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false, error: "Note must be text" };
  const v = clean(raw);
  if (v.length > TOPIC_LIMITS.noteMax) return { ok: false, error: `Note max ${TOPIC_LIMITS.noteMax} characters` };
  return { ok: true, value: v || null };
}

/**
 * Bulk paste: one topic per line. Accepts "1. Vectors", "- Vectors | 3", "Vectors, 3 classes".
 * The class count is the last "| N", ", N" or "- N" segment; anything else defaults to `defaultClasses`.
 */
export function parseTopicLines(text, defaultClasses = 1) {
  const topics = [];
  const errors = [];
  if (typeof text !== "string") return { topics, errors: [{ line: 0, message: "Paste some text" }] };
  const lines = text.split(/\r?\n/);
  let used = 0;
  lines.forEach((raw, idx) => {
    let line = clean(raw).replace(/^(?:[-*•]|\d{1,3}[.)])\s+/, "");
    if (!line) return;
    used++;
    let classes = defaultClasses;
    const m = /^(.*?)\s*(?:\||,|\s-\s)\s*(\d{1,3})\s*(?:classes?|class|cls|c)?\s*$/i.exec(line);
    if (m && m[1]) { line = clean(m[1]); classes = Number(m[2]); }
    const r = validateTopicInput({ title: line, plannedClasses: classes });
    if (!r.ok) errors.push({ line: idx + 1, message: r.errors.title ?? r.errors.plannedClasses ?? "Invalid line" });
    else topics.push({ title: r.value.title, plannedClasses: r.value.plannedClasses });
  });
  if (used > TOPIC_LIMITS.bulkLinesMax) {
    return { topics: [], errors: [{ line: 0, message: `Max ${TOPIC_LIMITS.bulkLinesMax} topics at a time` }] };
  }
  return { topics, errors };
}

// ---------------------------------------------------------------- daily target

/** The topic to suggest for the next class: the first one (by position) that is not done. */
export function suggestTarget(topics) {
  const sorted = [...topics].sort((a, b) => a.position - b.position);
  return sorted.find((t) => t.status !== "done")?.id ?? null;
}

/** A class can only be marked taught/cancelled for today or an earlier date (Dhaka). */
export function canRecordSession(dateIso, todayIso) {
  return isIsoDate(dateIso) && isIsoDate(todayIso) && dateIso <= todayIso;
}

// ---------------------------------------------------------------- progress

/**
 * Syllabus progress, weighted by planned classes, and a comparison with the planned schedule.
 *
 * topics:   [{ id, position, plannedClasses, plannedStart|null, status, taughtClasses }]
 * classDays: batch weekdays, e.g. ["sat","mon","wed"]
 * asOf:     last date that counts as "should be taught by now" (inclusive). Pass today if today's
 *           class is already held, otherwise yesterday, so the morning of a class day is not "behind".
 *
 * Topic schedule: a topic starts on its plannedStart; without one it starts on the first class day
 * after the previous topic ends. A topic with neither (the first one, no date) is "unscheduled" and is
 * left out of the pace comparison instead of being guessed.
 * A done topic counts fully, otherwise min(taught classes, planned classes).
 */
export function computeProgress({ topics, classDays, asOf }) {
  assertDate(asOf, "asOf");
  const sorted = [...topics].sort((a, b) => a.position - b.position);
  const totalClasses = sorted.reduce((s, t) => s + t.plannedClasses, 0);

  let doneClasses = 0;
  let scheduledTotal = 0;
  let scheduledDone = 0;
  let scheduledExpected = 0;
  let unscheduledTopics = 0;
  let cursorEnd = null;
  const perTopic = [];

  for (const t of sorted) {
    const actual = t.status === "done" ? t.plannedClasses : Math.min(Math.max(t.taughtClasses, 0), t.plannedClasses);
    doneClasses += actual;

    let start = t.plannedStart ?? (cursorEnd ? nextClassDate(classDays, addDays(cursorEnd, 1)) : null);
    if (start) start = nextClassDate(classDays, start); // a planned start on a non-class day begins at the next class
    const end = start ? nthClassDate(classDays, start, t.plannedClasses) : null;
    if (end) cursorEnd = end;

    let expected = null;
    if (start && end) {
      expected = Math.min(t.plannedClasses, classDatesBetween(classDays, start, asOf > end ? end : asOf).length);
      if (asOf < start) expected = 0;
      scheduledTotal += t.plannedClasses;
      scheduledDone += actual;
      scheduledExpected += expected;
    } else {
      unscheduledTopics++;
    }

    perTopic.push({
      id: t.id,
      pct: Math.round((actual / t.plannedClasses) * 100),
      actualClasses: actual,
      expectedClasses: expected,
      startDate: start,
      endDate: end,
    });
  }

  const pct = totalClasses === 0 ? 0 : Math.round((doneClasses / totalClasses) * 100);
  const expectedPct = scheduledTotal === 0 ? null : Math.round((scheduledExpected / scheduledTotal) * 100);
  const aheadClasses = scheduledTotal === 0 ? 0 : scheduledDone - scheduledExpected; // negative = behind

  let pace;
  if (sorted.length === 0) pace = "empty";
  else if (scheduledTotal === 0) pace = "unscheduled";
  else {
    const diffPct = (aheadClasses / scheduledTotal) * 100;
    pace = diffPct >= PACE_BAND_PCT ? "ahead" : diffPct <= -PACE_BAND_PCT ? "behind" : "on_track";
  }

  return {
    pct,
    totalClasses,
    doneClasses,
    topicsTotal: sorted.length,
    topicsDone: sorted.filter((t) => t.status === "done").length,
    expectedPct,
    aheadClasses,
    pace,
    unscheduledTopics,
    remainingClasses: totalClasses - doneClasses,
    perTopic,
  };
}
