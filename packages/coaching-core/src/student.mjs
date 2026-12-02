// Student / guardian / enrollment domain rules (Phase 1B). Pure functions, shared by API and forms.

export const GUARDIAN_RELATIONS = Object.freeze(["father", "mother", "other"]);
export const ENROLLMENT_STATUSES = Object.freeze(["active", "dropped"]);

export const STUDENT_LIMITS = Object.freeze({
  fullNameMax: 120,
  nicknameMax: 60,
  schoolCollegeMax: 160,
  curriculumMax: 120,
  parentNameMax: 120,
  addressMax: 300,
  feeOverrideMax: 1_000_000,
});

const clean = (s) => String(s).replace(/\s+/g, " ").trim();

/**
 * Bangladesh mobile number -> E.164 "+8801XXXXXXXXX", or null if it is not a valid BD mobile.
 * Accepts "01712345678", "8801712345678", "+8801712345678", with spaces or dashes.
 */
export function normalizeBdPhone(raw) {
  if (typeof raw !== "string") return null;
  let d = raw.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith("880")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  if (!/^1[3-9]\d{8}$/.test(d)) return null;
  return `+880${d}`;
}

/** Fee actually charged for an enrollment: the per-student override wins, otherwise the batch fee. */
export function effectiveFee(batchFee, feeOverride) {
  return feeOverride === null || feeOverride === undefined ? batchFee : feeOverride;
}

/** Can one more student join this batch right now? */
export function checkEnroll({ capacity, enrolled, batchStatus }) {
  if (batchStatus === "archived") return { allowed: false, reason: "BATCH_ARCHIVED" };
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("capacity must be a positive integer");
  if (!Number.isInteger(enrolled) || enrolled < 0) throw new RangeError("enrolled must be a non-negative integer");
  if (enrolled >= capacity) return { allowed: false, reason: "BATCH_FULL" };
  return { allowed: true, left: capacity - enrolled };
}

function optText(raw, label, max, errors, key) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  if (typeof raw !== "string") { errors[key] = `${label} must be text`; return null; }
  const v = clean(raw);
  if (v.length > max) { errors[key] = `${label} max ${max} characters`; return null; }
  return v;
}

/** Optional per-student fee override: whole taka >= 0, or null/"" for none. Returns { ok, value } | { ok:false }. */
export function parseFeeOverride(raw) {
  if (raw === undefined || raw === null || (typeof raw === "string" && raw.trim() === "")) return { ok: true, value: null };
  const n = typeof raw === "number" ? raw : /^\d+$/.test(String(raw).trim()) ? Number(String(raw).trim()) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > STUDENT_LIMITS.feeOverrideMax) return { ok: false };
  return { ok: true, value: n };
}

/**
 * Validate the student profile + primary guardian. Required: full name and guardian phone.
 * Returns { ok:true, value } or { ok:false, errors:{ field: message } }.
 */
export function validateStudentInput(input) {
  const errors = {};
  const src = input && typeof input === "object" ? input : {};
  const L = STUDENT_LIMITS;

  let fullName = "";
  if (typeof src.fullName !== "string" || !clean(src.fullName)) errors.fullName = "Full name is required";
  else if (clean(src.fullName).length > L.fullNameMax) errors.fullName = `Full name max ${L.fullNameMax} characters`;
  else fullName = clean(src.fullName);

  const nickname = optText(src.nickname, "Nickname", L.nicknameMax, errors, "nickname");
  const schoolCollege = optText(src.schoolCollege, "School/college", L.schoolCollegeMax, errors, "schoolCollege");
  const curriculum = optText(src.curriculum, "Curriculum", L.curriculumMax, errors, "curriculum");
  const fatherName = optText(src.fatherName, "Father's name", L.parentNameMax, errors, "fatherName");
  const motherName = optText(src.motherName, "Mother's name", L.parentNameMax, errors, "motherName");
  const address = optText(src.address, "Address", L.addressMax, errors, "address");
  const residentialAddress = optText(src.residentialAddress, "Residential address", L.addressMax, errors, "residentialAddress");

  const guardianPhone = normalizeBdPhone(src.guardianPhone);
  if (!guardianPhone) errors.guardianPhone = "Enter a valid Bangladesh mobile number, e.g. 01712345678";

  const guardianRelation = src.guardianRelation === undefined || src.guardianRelation === "" ? "father" : src.guardianRelation;
  if (!GUARDIAN_RELATIONS.includes(guardianRelation)) errors.guardianRelation = "Relation must be father, mother or other";

  let guardianName = optText(src.guardianName, "Guardian name", L.parentNameMax, errors, "guardianName");
  if (guardianName === null && !errors.guardianName) {
    guardianName = guardianRelation === "father" ? fatherName : guardianRelation === "mother" ? motherName : null;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      fullName, nickname, schoolCollege, curriculum, fatherName, motherName, address, residentialAddress,
      guardianPhone, guardianName, guardianRelation,
    },
  };
}
