/**
 * Step layout for the Okas console's multi-step forms.
 *
 * The owner asked for every create/enroll/request form to be "multilayer ba tab akare"
 * (multi-step or tabbed) instead of one long page. The step definitions live here, in the
 * shared core, so the form, the step rail and the "jump back to the step with the error"
 * logic cannot drift apart, and so the mapping is unit-testable without a DOM.
 *
 * Each step lists the form fields it owns. Validation still runs over the whole form (the
 * server re-checks anyway); the step list is only used to decide where to send the user when
 * something is wrong, so a step can never silently hide a required-field error.
 */

export const BATCH_STEPS = Object.freeze([
  Object.freeze({
    key: "identity",
    label: "Identity",
    hint: "Name, subject, class",
    fields: Object.freeze(["name", "subject", "classLevel", "location"]),
  }),
  Object.freeze({
    key: "schedule",
    label: "Schedule",
    hint: "Class days and time",
    fields: Object.freeze(["classDays", "startTime", "endTime"]),
  }),
  Object.freeze({
    key: "enrolment",
    label: "Seats & audience",
    hint: "Capacity, fee, who it is for",
    fields: Object.freeze(["capacity", "monthlyFee", "institutionType", "institutionNames", "curriculumType", "curriculumValues"]),
  }),
]);

const STUDENT_STEPS = Object.freeze([
  Object.freeze({
    key: "student",
    label: "Student",
    hint: "Name and school",
    fields: Object.freeze([
      "fullName", "nickname", "schoolCollege", "curriculum",
      "fatherName", "motherName", "address", "residentialAddress",
    ]),
  }),
  Object.freeze({
    key: "guardian",
    label: "Guardian",
    hint: "Who gets the alerts",
    fields: Object.freeze(["guardianPhone", "guardianName", "guardianRelation"]),
  }),
]);

const STUDENT_BATCH_STEP = Object.freeze({
  key: "batch",
  label: "Batch",
  hint: "Where they sit",
  fields: Object.freeze(["batchId", "feeOverride"]),
});

/** New admission: pick the batch first. Edit: the batch is not editable, so two steps. */
export function studentSteps(mode) {
  return mode === "create" ? Object.freeze([STUDENT_BATCH_STEP, ...STUDENT_STEPS]) : STUDENT_STEPS;
}

export const TEST_STEPS = Object.freeze([
  Object.freeze({
    key: "details",
    label: "Test",
    hint: "Batch and title",
    fields: Object.freeze(["batchId", "title"]),
  }),
  Object.freeze({
    key: "scoring",
    label: "Date & marks",
    hint: "When it was and out of what",
    fields: Object.freeze(["testDate", "maxMarks", "topicTitle"]),
  }),
]);

export const ABSENCE_STEPS = Object.freeze([
  Object.freeze({ key: "who", label: "Student", hint: "Who will be away", fields: Object.freeze(["studentId"]) }),
  Object.freeze({ key: "when", label: "Dates", hint: "From and to", fields: Object.freeze(["fromDate", "toDate"]) }),
  Object.freeze({ key: "why", label: "Reason", hint: "Optional note", fields: Object.freeze(["reason"]) }),
]);

export const BACKUP_STEPS = Object.freeze([
  Object.freeze({ key: "who", label: "Student", hint: "Who missed the class", fields: Object.freeze(["studentId"]) }),
  Object.freeze({ key: "when", label: "Date & reason", hint: "Preferred date, note", fields: Object.freeze(["requestedFor", "reason"]) }),
]);

export const TEACHER_STEPS = Object.freeze([
  Object.freeze({ key: "profile", label: "Profile", hint: "Name and contact", fields: Object.freeze(["fullName", "phone", "email", "subjects"]) }),
  Object.freeze({ key: "pay", label: "Pay & status", hint: "Salary, join date, status", fields: Object.freeze(["monthlyPay", "joinedOn", "status", "note"]) }),
]);

export const INVOICE_STEPS = Object.freeze([
  Object.freeze({ key: "who", label: "Student", hint: "Batch and student", fields: Object.freeze(["batchId", "studentId"]) }),
  Object.freeze({ key: "bill", label: "Amount & due", hint: "Month, taka, due date", fields: Object.freeze(["period", "amount", "dueAt"]) }),
]);

export const PAYMENT_STEPS = Object.freeze([
  Object.freeze({
    key: "batch",
    label: "Batch",
    hint: "Whose fee is it",
    fields: Object.freeze(["batchId"]),
  }),
  Object.freeze({
    key: "invoice",
    label: "Student",
    hint: "Pick the unpaid invoice",
    fields: Object.freeze(["invoiceId"]),
  }),
  Object.freeze({
    key: "settle",
    label: "How it was paid",
    hint: "Cash, guardian claim, note",
    fields: Object.freeze(["method", "note"]),
  }),
]);

/**
 * Which step owns a given error key. Unknown keys fall back to the last step that has any
 * error, so a server-side field error on a field no step lists still lands somewhere visible.
 */
export function stepIndexForError(steps, field) {
  const i = steps.findIndex((s) => s.fields.includes(field));
  return i;
}

/**
 * Index of the earliest step that owns an error, or 0 when there is nothing to fix.
 * `errors` is the shape both the client validator and the API return: field -> message.
 */
export function firstStepWithError(steps, errors) {
  if (!steps || !steps.length || !errors) return 0;
  const keys = Object.keys(errors).filter((k) => errors[k]);
  if (!keys.length) return 0;
  let best = -1;
  for (const key of keys) {
    const i = stepIndexForError(steps, key);
    if (i === -1) continue;
    if (best === -1 || i < best) best = i;
  }
  return best === -1 ? steps.length - 1 : best;
}

/** Q: does this step still have an error the user has to look at? */
export function stepHasError(steps, index, errors) {
  const step = steps && steps[index];
  if (!step || !errors) return false;
  return step.fields.some((f) => Boolean(errors[f]));
}

/** "done" / "current" / "todo" for the rail's dots. */
export function stepStatus(steps, index, current, errors) {
  if (index === current) return "current";
  if (stepHasError(steps, index, errors)) return "error";
  return index < current ? "done" : "todo";
}

/** 0-100 for the thin progress line above the rail. Never 100 until the last step is reached. */
export function stepProgressPct(steps, current) {
  const total = steps?.length ?? 0;
  if (!total) return 0;
  const clamped = Math.max(0, Math.min(current, total - 1));
  return Math.round(((clamped + 1) / total) * 100);
}
