export const WARN_AT_RATIO: number;
export function monthlyMessageCapForPlan(plan: { unlimitedAlerts?: boolean } | null, studentCount: number): number | null;

export type Role = "owner" | "assistant";
export const ROLES: readonly Role[];
export const OWNER_ONLY_PERMISSIONS: readonly string[];
/**
 * The permission set per role: the owner holds "*", the assistant holds the listed verbs.
 * The /admin role matrix reads this to show what each role can actually do.
 */
export const PERMISSIONS: { readonly owner: string; readonly assistant: readonly string[] };
export function isOwnerOnly(permission: string): boolean;
export function can(role: string, permission: string): boolean;

export interface NavItem { key: string; label: string; path?: string; permission: string; children?: NavItem[] }
export const NAV: readonly NavItem[];
export function navForRole(role: string): NavItem[];

export type WeekDay = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";
export type SpecificOrMixed = "specific" | "mixed";
export type BatchStatus = "active" | "archived";
export const WEEK_DAYS: readonly WeekDay[];
export const DAY_LABELS: Readonly<Record<WeekDay, string>>;
export const INSTITUTION_TYPES: readonly SpecificOrMixed[];
export const CURRICULUM_TYPES: readonly SpecificOrMixed[];
export const BATCH_STATUSES: readonly BatchStatus[];
export const BATCH_LIMITS: Readonly<{
  nameMax: number; subjectMax: number; classLevelMax: number; locationMax: number;
  listItemMax: number; listMax: number; capacityMax: number; monthlyFeeMax: number;
}>;

export interface BatchInput {
  name: string;
  subject: string;
  classLevel: string;
  location: string | null;
  classDays: WeekDay[];
  startTime: string; // "HH:MM" 24h
  endTime: string;
  capacity: number;
  monthlyFee: number; // whole BDT
  institutionType: SpecificOrMixed;
  institutionNames: string[];
  curriculumType: SpecificOrMixed;
  curriculumValues: string[];
}
export type BatchErrors = Partial<Record<keyof BatchInput, string>>;
export function validateBatchInput(input: unknown): { ok: true; value: BatchInput } | { ok: false; errors: BatchErrors };
export function normalizeTime(value: unknown): string | null;
export function timeToMinutes(hhmm: string): number;
export function durationMinutes(startTime: string, endTime: string): number;
export function formatTime12(hhmm: string): string;
export function formatSchedule(b: { classDays: readonly string[]; startTime: string; endTime: string }): string;
export function seatsLeft(capacity: number, enrolled: number): { left: number; full: boolean };

export type GuardianRelation = "father" | "mother" | "other";
export type EnrollmentStatus = "active" | "dropped";
export const GUARDIAN_RELATIONS: readonly GuardianRelation[];
export const ENROLLMENT_STATUSES: readonly EnrollmentStatus[];
export const STUDENT_LIMITS: Readonly<{
  fullNameMax: number; nicknameMax: number; schoolCollegeMax: number; curriculumMax: number;
  parentNameMax: number; addressMax: number; feeOverrideMax: number;
}>;
export interface StudentInput {
  fullName: string;
  nickname: string | null;
  schoolCollege: string | null;
  curriculum: string | null;
  fatherName: string | null;
  motherName: string | null;
  address: string | null;
  residentialAddress: string | null;
  guardianPhone: string; // E.164 "+8801XXXXXXXXX"
  guardianName: string | null;
  guardianRelation: GuardianRelation;
}
export type StudentErrors = Partial<Record<keyof StudentInput, string>>;
export function validateStudentInput(input: unknown): { ok: true; value: StudentInput } | { ok: false; errors: StudentErrors };
export function normalizeBdPhone(raw: unknown): string | null;
export function effectiveFee(batchFee: number, feeOverride: number | null | undefined): number;
export function parseFeeOverride(raw: unknown): { ok: true; value: number | null } | { ok: false };
export function checkEnroll(a: { capacity: number; enrolled: number; batchStatus: string }):
  { allowed: true; left: number } | { allowed: false; reason: "BATCH_FULL" | "BATCH_ARCHIVED" };

// ---- Phase 2: syllabus, topics, daily target, progress ----
export type TopicStatus = "pending" | "in_progress" | "done";
export type SessionStatus = "planned" | "held" | "cancelled";
export type Pace = "empty" | "unscheduled" | "ahead" | "on_track" | "behind";
export const TOPIC_STATUSES: readonly TopicStatus[];
export const SESSION_STATUSES: readonly SessionStatus[];
export const TOPIC_LIMITS: Readonly<{
  titleMax: number; plannedClassesMax: number; topicsPerBatchMax: number; bulkLinesMax: number; noteMax: number;
}>;
export const PACE_BAND_PCT: number;

export function isIsoDate(value: unknown): value is string;
export function addDays(iso: string, n: number): string;
export function weekdayOf(iso: string): WeekDay;
export function isClassDay(classDays: readonly string[], iso: string): boolean;
export function todayInDhaka(now?: Date): string;
export function nextClassDate(classDays: readonly string[], fromIso: string): string | null;
export function classDatesBetween(classDays: readonly string[], fromIso: string, toIso: string): string[];
export function nthClassDate(classDays: readonly string[], startIso: string, n: number): string | null;

export interface TopicInput { title: string; plannedClasses: number; plannedStart: string | null; status: TopicStatus }
export type TopicErrors = Partial<Record<keyof TopicInput, string>>;
export function validateTopicInput(input: unknown): { ok: true; value: TopicInput } | { ok: false; errors: TopicErrors };
export function validateNote(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string };
export function parseTopicLines(text: unknown, defaultClasses?: number): {
  topics: { title: string; plannedClasses: number }[];
  errors: { line: number; message: string }[];
};
export function suggestTarget(topics: readonly { id: number; position: number; status: string }[]): number | null;
export function canRecordSession(dateIso: string, todayIso: string): boolean;

export interface ProgressTopic {
  id: number; position: number; plannedClasses: number; plannedStart: string | null;
  status: TopicStatus; taughtClasses: number;
}
export interface TopicProgress {
  id: number; pct: number; actualClasses: number; expectedClasses: number | null;
  startDate: string | null; endDate: string | null;
}
export interface Progress {
  pct: number; totalClasses: number; doneClasses: number; remainingClasses: number;
  topicsTotal: number; topicsDone: number;
  expectedPct: number | null; aheadClasses: number; pace: Pace; unscheduledTopics: number;
  perTopic: TopicProgress[];
}
export function computeProgress(a: { topics: readonly ProgressTopic[]; classDays: readonly string[]; asOf: string }): Progress;

// ---- Phase 3A: attendance ----
export type AttendanceStatus = "present" | "absent" | "late";
export type AlertKind = "absent" | "late";
export type AlertStatus = "pending" | "sent" | "cancelled";
export const ATTENDANCE_STATUSES: readonly AttendanceStatus[];
export const ALERT_KINDS: readonly AlertKind[];
export const ALERT_STATUSES: readonly AlertStatus[];
export const ATTENDANCE_LIMITS: Readonly<{ minutesLateMin: number; minutesLateMax: number; recordsMax: number; backfillDays: number }>;
export interface AttendanceRecord { studentId: number; status: AttendanceStatus; minutesLate: number | null }
export function validateAttendanceRecords(raw: unknown):
  { ok: true; value: AttendanceRecord[] } | { ok: false; errors: { index: number; message: string }[] };
export function summarizeAttendance(rows: readonly { status?: string | null }[]):
  { total: number; present: number; absent: number; late: number; unmarked: number };
export function planAlerts(prev: string | null | undefined, next: string | null | undefined): { enqueue: AlertKind | null; cancel: AlertKind | null };
export function sameMark(a: { status: string; minutesLate?: number | null } | null | undefined, b: { status: string; minutesLate?: number | null } | null | undefined): boolean;

// ---- Shared date helper ----
export function daysBetween(fromIso: string, toIso: string): number;

// ---- Phase 3B: presence report ----
export const REPORT_LIMITS: Readonly<{
  maxRangeDays: number; defaultDays: number; repeatLateMin: number; repeatAbsentMin: number;
  lowAttendancePct: number; lowAttendanceMinClasses: number; absentRowsMax: number; studentsMax: number;
}>;
export function resolveRange(q: { from?: unknown; to?: unknown } | undefined, today: string):
  { ok: true; from: string; to: string; days: number } | { ok: false; error: string };
export interface PerformanceFlags { repeatLate: boolean; repeatAbsent: boolean; lowAttendance: boolean }
export interface StudentPerformance {
  present: number; absent: number; late: number; marked: number;
  attendancePct: number | null; avgMinutesLate: number | null; flags: PerformanceFlags;
}
export function studentPerformance(c?: { present?: number; absent?: number; late?: number; minutesLateTotal?: number }): StudentPerformance;
export function needsAttention(p: { flags: PerformanceFlags }): boolean;
export function sortPerformance<T extends { studentId: number; fullName: string; attendancePct: number | null; flags: PerformanceFlags }>(rows: readonly T[]): T[];
export function reportTotals(rows: readonly { present: number; absent: number; late: number }[], classesTaken: number):
  { classesTaken: number; marks: number; present: number; absent: number; late: number; attendancePct: number | null };
export interface AbsenceWho { studentId: number; fullName: string; nickname: string | null }
export interface AbsenceDay {
  date: string; batchId: number; batchName: string;
  absent: AbsenceWho[]; late: (AbsenceWho & { minutesLate: number | null })[];
}
export function groupAbsences(rows: readonly {
  date: string; batchId: number; batchName: string; studentId: number; fullName: string; nickname?: string | null;
  status: string; minutesLate?: number | null;
}[]): AbsenceDay[];

// ---- Phase 4A: invoices and payments ----
export type InvoiceStatus = "pending" | "claimed" | "paid" | "rejected" | "void";
export type InvoiceDisplayStatus = InvoiceStatus | "overdue";
export type InvoiceAction = "claim" | "mark_paid" | "confirm" | "reject" | "void";
export type PaymentMethod = "cash" | "gateway";
export type PaymentStatus = "claimed" | "verified" | "rejected";
export type ClaimSource = "manual" | "whatsapp" | "gateway";
export const INVOICE_STATUSES: readonly InvoiceStatus[];
export const PAYMENT_METHODS: readonly PaymentMethod[];
export const PAYMENT_STATUSES: readonly PaymentStatus[];
export const CLAIM_SOURCES: readonly ClaimSource[];
export const INVOICE_ACTIONS: readonly InvoiceAction[];
export const PAYMENT_LIMITS: Readonly<{
  dueDayMin: number; dueDayMax: number; defaultDueDay: number; noteMax: number;
  newJoinGraceDays: number; pageSizeMax: number; pageSizeDefault: number; recentPeriods: number;
}>;
export function isPeriod(value: unknown): value is string;
export function periodOf(iso: string): string;
export function periodStart(period: string): string;
export function periodEnd(period: string): string;
export function recentPeriods(todayIso: string, n?: number): string[];
export function dueDateFor(a: { period: string; dueDay: number; joinedAt?: string | null }): string;
export function dueDateIso(dueAt: string | Date | null | undefined): string;
export function isOverdue(dueAt: string | Date | null | undefined, todayIso: string): boolean;
export function daysLate(dueIso: string, todayIso: string): number;
export function invoiceNumber(period: string, id: number): string;
export function displayStatus(inv: { status: string; dueAt: string }, todayIso: string): InvoiceDisplayStatus;
export function nextInvoiceStatus(status: string, action: string): InvoiceStatus | null;
export const GATEWAY_PAYABLE_STATUSES: readonly string[];
export function canApplyGatewayPayment(status: string): boolean;
export type GatewayPaymentDecision = "applied" | "already_paid" | "invoice_closed" | "amount_mismatch";
export function gatewayPaymentDecision(input: {
  invoiceStatus: string; invoiceAmount: number; paidAmount: number;
}): GatewayPaymentDecision;
export function validateDueDay(raw: unknown): { ok: true; value: number } | { ok: false; error: string };
export function validatePaymentNote(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string };
export interface InvoiceSummary {
  count: number; billed: number; paidCount: number; paid: number; claimedCount: number; claimed: number;
  outstandingCount: number; outstanding: number; overdueCount: number; overdue: number; collectionPct: number;
}
export function claimSettlement(input: {
  invoiceAmount: number;
  verifiedSoFar?: number;
  claimAmount?: number;
}): { settled: boolean; total: number; remaining: number; overpaid: number };
export function outstandingAmount(invoiceAmount: number, verifiedSoFar?: number): number;
export function summarizeInvoices(rows: readonly { amount: number; status: string; dueAt: string }[], todayIso: string): InvoiceSummary;

// --- Phase 5: guardian messaging -----------------------------------------------------------------------------------
export type MessageChannel = "whatsapp" | "sms" | "log";
export type MessageStatus = "queued" | "sending" | "sent" | "failed" | "skipped";
export type MessageTemplate =
  | "invoice_created" | "payment_due" | "payment_received" | "payment_not_received"
  | "absent" | "late" | "test_result" | "welcome" | "announcement";
export type InboundIntent = "paid" | "stop" | "help" | "balance" | "unknown";
export const MESSAGE_CHANNELS: readonly MessageChannel[];
export const MESSAGE_STATUSES: readonly MessageStatus[];
export const MESSAGE_TEMPLATES: Readonly<{
  invoiceCreated: "invoice_created"; paymentDue: "payment_due"; paymentReceived: "payment_received";
  paymentNotReceived: "payment_not_received"; absent: "absent"; late: "late"; testResult: "test_result"; welcome: "welcome"; announcement: "announcement";
}>;
export const MESSAGE_TEMPLATE_IDS: readonly MessageTemplate[];
export const MESSAGE_CAP_PER_STUDENT: number;
export const MESSAGE_CAP_FLOOR: number;
export function monthlyMessageCap(studentCount: number): number;
export const LAPSE_GRACE_DAYS: number;
export function isLapsed(periodEnd: string | null | undefined, now?: Date, graceDays?: number): boolean;

export const MESSAGE_LIMITS: Readonly<{
  bodyMax: number; maxAttempts: number; retryBaseSeconds: number; retryMaxSeconds: number;
  batchSize: number; logPageMax: number; inboundBodyMax: number;
}>;
export function renderMessage(template: string, ctx?: Record<string, unknown>): string | null;
export function canMessageGuardian(guardian: { phone?: string | null; whatsappOptIn?: boolean; whatsapp_opt_in?: boolean } | null | undefined): boolean;
export function whatsappTarget(phone: string | null | undefined): string | null;
export function retryDelaySeconds(attempts: number): number;
export function shouldRetry(attempts: number): boolean;
export function isRetryableStatus(status: string): boolean;
export function parseInboundIntent(body: string | null | undefined): InboundIntent;
export function summarizeMessages(rows: readonly { status?: string }[]): {
  total: number; queued: number; sending: number; sent: number; failed: number; skipped: number;
};
export function alertDedupeKey(alertId: number): string;
export function invoiceCreatedDedupeKey(invoiceId: number): string;
export function testResultDedupeKey(resultId: number): string;

// --- Phase 6: tests, marks, mastery --------------------------------------------------------------------------------
export const TEST_LIMITS: Readonly<{
  titleMax: number; maxMarksMax: number; noteMax: number; fileUrlMax: number; pageMax: number; passPct: number;
}>;
export function gradeOf(pct: number): string;
export function percentOf(marks: number, maxMarks: number): number | null;
export function validateTestInput(input: unknown, today?: string): 
  | { ok: true; value: { title: string; testDate: string; maxMarks: number; batchId: number | null; topicId: number | null } }
  | { ok: false; errors: Record<string, string> };
export function parseMarks(raw: unknown, maxMarks: number): { ok: true; value: number | null } | { ok: false; error: string };
export function averagePct(series: readonly number[]): number | null;
export function improvementOf(series: readonly number[]): { first: number; last: number; delta: number; pct: number; direction: "up" | "down" | "flat" } | null;
export function masteryOf(series: readonly number[]): number | null;
export function isPass(pct: number, passPct?: number): boolean;

/* ---- Okas subscription tiers (owner-stated, admin overridable) ---- */
export type OkasPlanKey =
  | "lite" | "lite_plus"
  | "go" | "go_plus" | "go_premium"
  | "xp" | "xp_plus" | "xp_premium"
  | "hexa" | "hexa_plus" | "hexa_premium"
  | "corpo";
export type OkasPlanBasis = "flat" | "contact";
export type OkasPlanFamily = "lite" | "go" | "xp" | "hexa" | "corpo";
export type OkasPlanVariant = "base" | "plus" | "premium";
export type OkasAlertKind = "payment" | "schedule" | "absence" | "test";
export interface OkasPlan {
  readonly key: OkasPlanKey;
  readonly name: string;
  readonly family: OkasPlanFamily;
  readonly variant: OkasPlanVariant;
  readonly sortOrder: number;
  readonly priceBdt: number | null;
  readonly priceLabel: string | null;
  readonly studentLimit: number | null;
  readonly minStudents: number;
  readonly overagePerStudentBdt: number;
  readonly contactOnly: boolean;
  readonly basis: OkasPlanBasis;
  readonly multiplierHint: null;
  readonly alerts: readonly OkasAlertKind[];
  readonly unlimitedAlerts: boolean;
  readonly personalAssistant: boolean;
  readonly paymentCalls: boolean;
  readonly tagline: string;
  readonly stated: readonly string[];
}
export const OKAS_PLAN_BASES: readonly OkasPlanBasis[];
export const OKAS_PLAN_FAMILIES: readonly OkasPlanFamily[];
export const OKAS_PLAN_VARIANTS: readonly OkasPlanVariant[];
export const OKAS_ALERT_KINDS: readonly OkasAlertKind[];
export const OVERAGE_PER_STUDENT_BDT: number;
export const OKAS_PLAN_CATALOG: readonly OkasPlan[];
export const LEGACY_PLAN_KEY_MAP: Readonly<Record<string, OkasPlanKey>>;
export const PLAN_OVERRIDE_LIMITS: Readonly<{ priceMax: number; studentLimitMin: number; studentLimitMax: number }>;
export function normalizePlanKey(key: unknown): OkasPlanKey | null;
export function okasPlanKeys(): OkasPlanKey[];
export function okasPlan(key: string): OkasPlan | null;
export interface OkasPlanOverride { priceBdt?: number | null; studentLimit?: number | null }
export interface ResolvedOkasPlan extends Omit<OkasPlan, "priceBdt" | "studentLimit"> {
  priceBdt: number | null;
  studentLimit: number | null;
  priceSource: "catalog" | "override" | "unset";
  limitSource: "catalog" | "override" | "unset";
}
export function resolveOkasPlan(key: string, override?: OkasPlanOverride | null): ResolvedOkasPlan | null;
export function validatePlanOverride(input: unknown): { ok: true; value: { priceBdt: number | null; studentLimit: number | null } } | { ok: false; errors: { priceBdt?: string; studentLimit?: string } };
export interface OkasQuote { baseBdt: number; extraStudents: number; extraBdt: number; totalBdt: number; sortable: boolean }
export function okasPlanQuote(plan: Pick<ResolvedOkasPlan, "priceBdt" | "studentLimit" | "overagePerStudentBdt" | "contactOnly"> | null, students?: number | null): OkasQuote | null;
export function okasCapacity(plan: ResolvedOkasPlan | null, activeStudents: number): { known: boolean; allowed: boolean; left: number | null; full: boolean };
export function canEnrollOnPlan(plan: Pick<ResolvedOkasPlan, "studentLimit"> | null, currentStudents: number): { allowed: boolean; billedAsExtra: boolean };
export function nearPlanLimit(plan: Pick<ResolvedOkasPlan, "studentLimit"> | null, currentStudents: number): boolean;
export function planAllowsAlert(plan: Pick<ResolvedOkasPlan, "alerts"> | null, kind: OkasAlertKind): boolean;
export function suggestUpgrade(plan: ResolvedOkasPlan | null, students: number, overrides?: Record<string, OkasPlanOverride>): { planKey: OkasPlanKey; totalBdt: number | null; savesBdt: number | null; reason: "cheaper_than_overage" | "above_hexa" } | null;

/* ---- Console operations: quick view, merge, migrate, requests, heatmap ---- */
export interface QuickViewAttendance { present?: number; absent?: number; late?: number; expected?: number }
export interface QuickViewTest { marks: number | null; total: number | null }
export interface QuickView {
  sessionsExpected: number; present: number; absent: number; late: number;
  absenceRatePct: number | null; attendanceRatePct: number | null;
  testsCounted: number; testPerformancePct: number | null;
  payment: { dueBdt: number; paidBdt: number; state: "due" | "paid" | "none" };
}
export function quickView(input?: { attendance?: QuickViewAttendance; tests?: QuickViewTest[]; dueBdt?: number; paidBdt?: number }): QuickView;

export function planBatchMerge(input: {
  targetCapacity?: number | null; targetActive?: number; targetStudentIds?: number[];
  sourceStudents?: { studentId: number; feeOverride?: number | null }[];
}): {
  ok: boolean; moves: { studentId: number; feeOverride: number | null }[];
  alreadyEnrolled: { studentId: number; feeOverride: number | null }[];
  seatsNeeded: number; seatsLeft: number | null; overflow: number;
};
export function planStudentMigration(input: { targetCapacity?: number | null; targetActive?: number; alreadyInTarget?: boolean }): { ok: boolean; reason: "already_enrolled" | "full" | null };

export type AbsenceRequestStatus = "pending" | "approved" | "rejected" | "cancelled";
export type BackupRequestStatus = "pending" | "scheduled" | "declined" | "cancelled" | "completed";
export const ABSENCE_REQUEST_STATUSES: readonly AbsenceRequestStatus[];
export const BACKUP_CLASS_STATUSES: readonly BackupRequestStatus[];
export function canTransitionAbsenceRequest(from: string, to: string): boolean;
export function canTransitionBackupRequest(from: string, to: string): boolean;
export function backupScheduleProblems(input: {
  request: { workspaceId: number; batchId?: number | null; preferredDate?: string | null; preferredTime?: string | null };
  session: { workspaceId: number; batchId?: number | null; sessionDate?: string | null; slotTime?: string | null; status?: string | null } | null;
  todayIso: string;
}): string[];
export function validateAbsenceRequest(input: unknown): { ok: true; value: { fromDate: string; toDate: string; reason: string } } | { ok: false; errors: Record<string, string> };
export function validateBackupRequest(input: unknown): { ok: true; value: { missedDate: string; preferredDate: string; preferredTime: string; reason: string } } | { ok: false; errors: Record<string, string> };

export interface HeatmapCell { date: string; present: number; absent: number; late: number; total: number; status: "present" | "absent" | "late" | "none" }
export function attendanceHeatmap(input: { todayIso: string; days?: number; events?: { date: string; status?: string }[] }): { startIso: string | null; endIso: string | null; cells: HeatmapCell[]; max: number };

export type FormStep = { readonly key: string; readonly label: string; readonly hint: string; readonly fields: readonly string[] };
export const BATCH_STEPS: readonly FormStep[];
export function studentSteps(mode: "create" | "edit" | string): readonly FormStep[];
export const TEST_STEPS: readonly FormStep[];
export const PAYMENT_STEPS: readonly FormStep[];
export const TEACHER_STEPS: readonly FormStep[];
export const INVOICE_STEPS: readonly FormStep[];
export const ABSENCE_STEPS: readonly FormStep[];
export const BACKUP_STEPS: readonly FormStep[];
export function stepIndexForError(steps: readonly FormStep[], field: string): number;
export function firstStepWithError(steps: readonly FormStep[], errors: Record<string, string> | null | undefined): number;
export function stepHasError(steps: readonly FormStep[], index: number, errors: Record<string, string> | null | undefined): boolean;
export function stepStatus(steps: readonly FormStep[], index: number, current: number, errors: Record<string, string> | null | undefined): "current" | "done" | "todo" | "error";
export function stepProgressPct(steps: readonly FormStep[], current: number): number;

// People pages: batch → students, teacher → students, guardian → students.
export const PEOPLE_AT_RISK_ABSENCE_PCT: number;
export interface PeopleStudentLike { dueBdt?: number | null; absenceRatePct?: number | null; testPct?: number | null }
export interface PeopleRollup {
  students: number; dueBdt: number; dueStudents: number;
  avgAbsencePct: number; avgTestPct: number | null; atRisk: number;
}
export interface TeacherRollup extends PeopleRollup { batches: number }
export function normalizeGuardianPhone(raw: unknown): string | null;
export function peopleRollup(students: readonly PeopleStudentLike[] | null | undefined): PeopleRollup;
export function teacherRollup(
  students: readonly PeopleStudentLike[] | null | undefined,
  batches: readonly unknown[] | null | undefined,
): TeacherRollup;
export function guardianRollup(students: readonly PeopleStudentLike[] | null | undefined): PeopleRollup;
