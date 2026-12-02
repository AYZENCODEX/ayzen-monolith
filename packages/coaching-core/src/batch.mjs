// Batch domain rules (Phase 1A). Pure functions: no DB, no network. The API route and the
// Create/Edit Batch form both call validateBatchInput, so the rules live in exactly one place.

export const WEEK_DAYS = Object.freeze(["sat", "sun", "mon", "tue", "wed", "thu", "fri"]);
export const DAY_LABELS = Object.freeze({
  sat: "Sat", sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri",
});
export const INSTITUTION_TYPES = Object.freeze(["specific", "mixed"]);
export const CURRICULUM_TYPES = Object.freeze(["specific", "mixed"]);
export const BATCH_STATUSES = Object.freeze(["active", "archived"]);

export const BATCH_LIMITS = Object.freeze({
  nameMax: 120,
  subjectMax: 120,
  classLevelMax: 60,
  locationMax: 200,
  listItemMax: 120,
  listMax: 20,
  capacityMax: 500,
  monthlyFeeMax: 1_000_000, // whole BDT
});

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const clean = (s) => String(s).replace(/\s+/g, " ").trim();

/** "4:00" / "04:00" -> "04:00"; anything else -> null. */
export function normalizeTime(value) {
  if (typeof value !== "string") return null;
  const m = TIME_RE.exec(value.trim());
  if (!m) return null;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

export function timeToMinutes(hhmm) {
  const t = normalizeTime(hhmm);
  if (!t) throw new RangeError(`invalid time: ${hhmm}`);
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
}

export function durationMinutes(startTime, endTime) {
  return timeToMinutes(endTime) - timeToMinutes(startTime);
}

/** "16:00" -> "4:00 PM" */
export function formatTime12(hhmm) {
  const mins = timeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "Sat, Mon, Wed · 4:00 PM – 5:30 PM (90 min)" */
export function formatSchedule({ classDays, startTime, endTime }) {
  const days = WEEK_DAYS.filter((d) => classDays.includes(d)).map((d) => DAY_LABELS[d]).join(", ");
  const mins = durationMinutes(startTime, endTime);
  return `${days} · ${formatTime12(startTime)} – ${formatTime12(endTime)} (${mins} min)`;
}

/** Seats left and whether the batch is full. Used by Phase 1B enroll check too. */
export function seatsLeft(capacity, enrolled) {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("capacity must be a positive integer");
  if (!Number.isInteger(enrolled) || enrolled < 0) throw new RangeError("enrolled must be a non-negative integer");
  const left = Math.max(0, capacity - enrolled);
  return { left, full: enrolled >= capacity };
}

function dedupeList(raw, label, errors, key) {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) { errors[key] = `${label} must be a list`; return []; }
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== "string") { errors[key] = `${label} must contain text only`; return []; }
    const v = clean(item);
    if (!v) continue;
    if (v.length > BATCH_LIMITS.listItemMax) { errors[key] = `${label}: each item max ${BATCH_LIMITS.listItemMax} characters`; return []; }
    const k = v.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
  }
  if (out.length > BATCH_LIMITS.listMax) errors[key] = `${label}: max ${BATCH_LIMITS.listMax} items`;
  return out;
}

function reqText(raw, label, max, errors, key) {
  if (typeof raw !== "string" || !clean(raw)) { errors[key] = `${label} is required`; return ""; }
  const v = clean(raw);
  if (v.length > max) { errors[key] = `${label} max ${max} characters`; return ""; }
  return v;
}

function wholeNumber(raw) {
  if (typeof raw === "number") return Number.isInteger(raw) ? raw : NaN;
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return NaN;
}

/**
 * Validate + normalise a full batch payload (create, or an edit merged with the stored row).
 * Returns { ok: true, value } or { ok: false, errors: { field: message } }.
 */
export function validateBatchInput(input) {
  const errors = {};
  const src = input && typeof input === "object" ? input : {};

  const name = reqText(src.name, "Batch name", BATCH_LIMITS.nameMax, errors, "name");
  const subject = reqText(src.subject, "Subject", BATCH_LIMITS.subjectMax, errors, "subject");
  const classLevel = reqText(src.classLevel, "Class", BATCH_LIMITS.classLevelMax, errors, "classLevel");

  let location = null;
  if (src.location !== undefined && src.location !== null && String(src.location).trim() !== "") {
    location = clean(src.location);
    if (location.length > BATCH_LIMITS.locationMax) errors.location = `Location max ${BATCH_LIMITS.locationMax} characters`;
  }

  // class days
  let classDays = [];
  if (!Array.isArray(src.classDays) || src.classDays.some((d) => !WEEK_DAYS.includes(d))) {
    errors.classDays = "Pick class days from Sat to Fri";
  } else {
    classDays = WEEK_DAYS.filter((d) => src.classDays.includes(d));
    if (classDays.length === 0) errors.classDays = "Pick at least one class day";
  }

  // times
  const startTime = normalizeTime(src.startTime);
  const endTime = normalizeTime(src.endTime);
  if (!startTime) errors.startTime = "Start time must be HH:MM";
  if (!endTime) errors.endTime = "End time must be HH:MM";
  if (startTime && endTime && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
    errors.endTime = "End time must be after start time";
  }

  // numbers
  const capacity = wholeNumber(src.capacity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > BATCH_LIMITS.capacityMax) {
    errors.capacity = `Capacity must be a whole number from 1 to ${BATCH_LIMITS.capacityMax}`;
  }
  const monthlyFee = wholeNumber(src.monthlyFee);
  if (!Number.isInteger(monthlyFee) || monthlyFee < 0 || monthlyFee > BATCH_LIMITS.monthlyFeeMax) {
    errors.monthlyFee = `Monthly fee must be a whole taka amount from 0 to ${BATCH_LIMITS.monthlyFeeMax}`;
  }

  // institution / curriculum
  const institutionType = src.institutionType;
  if (!INSTITUTION_TYPES.includes(institutionType)) errors.institutionType = "Choose specific or mixed";
  const institutionNames = dedupeList(src.institutionNames, "School/college", errors, "institutionNames");
  if (institutionType === "specific" && institutionNames.length === 0 && !errors.institutionNames) {
    errors.institutionNames = "Add at least one school/college for a specific batch";
  }

  const curriculumType = src.curriculumType;
  if (!CURRICULUM_TYPES.includes(curriculumType)) errors.curriculumType = "Choose specific or mixed";
  const curriculumValues = dedupeList(src.curriculumValues, "Curriculum", errors, "curriculumValues");
  if (curriculumType === "specific" && curriculumValues.length === 0 && !errors.curriculumValues) {
    errors.curriculumValues = "Add at least one curriculum for a specific batch";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      name, subject, classLevel, location, classDays, startTime, endTime,
      capacity, monthlyFee, institutionType, institutionNames, curriculumType, curriculumValues,
    },
  };
}
