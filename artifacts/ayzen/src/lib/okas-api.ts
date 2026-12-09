import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";

/* ---------- shared shapes (mirror artifacts/api-server/src/routes/coaching-ops.ts) ---------- */

export interface BatchCardRow {
  id: number; name: string; subject: string | null; classLevel: string | null; status: string;
  classDays: string[]; startTime: string; endTime: string; location: string | null;
  monthlyFee: number; archivedAt: string | null; capacity: number;
  studentCount: number; dueBdt: number; nextSessionDate: string | null; canMerge: boolean;
  teacherName?: string | null;
}

export interface Guardian { id: number; name: string; phone: string; relation: string | null; whatsappOptIn: boolean }

export interface RosterRow {
  enrollmentId: number; studentId: number; fullName: string; nickname: string | null;
  joinedAt: string | null; status: string; feeOverride: number | null;
  absenceRatePct: number; dueBdt: number; testPct: number | null; guardians: Guardian[];
}
export interface Roster {
  batch: { id: number; name: string; subject: string | null; classLevel: string | null; capacity: number; status: string };
  students: RosterRow[];
}

export interface StudentCore {
  id: number; fullName: string; nickname: string | null; schoolCollege: string | null; curriculum: string | null;
  fatherName: string | null; motherName: string | null; address: string | null; residentialAddress: string | null;
}
export interface Metrics {
  absenceRatePct: number | null; testPerformancePct: number | null; testsCounted?: number;
  sessions: number; present: number; absent: number;
}
export interface PaymentSummary { dueBdt: number; paidBdt: number; state: "due" | "paid" | "none" }

export interface QuickView {
  student: StudentCore;
  batches: { batchId: number; batchName: string; status: string; joinedAt: string | null }[];
  metrics: Metrics; payment: PaymentSummary; guardians: Guardian[];
}

export interface HeatCell { date: string; present: number; absent: number; late: number; total: number; status: "present" | "absent" | "late" | "none" }
export interface Student360 {
  student: StudentCore;
  batches: QuickView["batches"];
  guardians: Guardian[];
  metrics: Metrics; payment: PaymentSummary;
  invoices: { id: number; batchId: number; period: string; amount: number; status: string; dueAt: string | null; paidAt: string | null }[];
  payments: { id: number; invoiceId: number; method: string; amount: number; status: string; verifiedAt: string | null; createdAt: string; period: string }[];
  progress: { batchId: number; batchName: string; topicsTotal: number; topicsDone: number; topics: { id: number; title: string; status: string; masteryPct: number | null }[] }[];
  tests: { id: number; testId: number; marks: string | number | null; recordedAt: string; title: string | null; maxMarks: number | null; testDate: string | null }[];
  attendance: { startIso: string | null; endIso: string | null; cells: HeatCell[]; max: number };
}

export interface MergePlan {
  ok: boolean; moves: { studentId: number }[]; alreadyEnrolled: { studentId: number }[];
  seatsNeeded: number; seatsLeft: number | null; overflow: number;
}
export interface MergePreview {
  preview: true; target: { id: number; name: string; capacity: number; active: number };
  sources: { id: number; name: string }[]; plan: MergePlan; nameByStudentId: Record<string, string>;
}
export interface MigrateVerdict { ok: boolean; reason: "already_enrolled" | "full" | null }
export interface MigratePreview {
  preview: true; target: { id: number; name: string; active: number; capacity: number };
  current: { id: number; batchId: number; batchName: string }[]; verdict: MigrateVerdict;
}

export interface PlanTier {
  key: string; name: string; priceBdt: number | null; priceLabel: string | null; studentLimit: number | null;
  basis: string | null; note: string | null; overrideAllowed?: boolean; contactOnly?: boolean;
  tagline?: string; family?: string; variant?: string; alerts?: string[]; unlimitedAlerts?: boolean;
  personalAssistant?: boolean; paymentCalls?: boolean; overagePerStudentBdt?: number;
  stated: { priceBdt: number | null; priceLabel: string | null; studentLimit: number | null };
  override: { priceBdt: number | null; studentLimit: number | null; updatedAt: string } | null;
}

export interface AbsenceRequestRow {
  id: number; studentId: number; studentName: string; batchId: number | null; batchName: string | null;
  fromDate: string; toDate: string; reason: string | null; status: string;
  decisionNote: string | null; decidedAt: string | null; createdAt: string;
}

export interface BackupRequestRow {
  id: number; studentId: number; studentName: string; batchId: number | null; batchName: string | null;
  missedSessionId: number | null; requestedFor: string | null; status: string;
  decisionNote: string | null; decidedAt: string | null; createdAt: string;
}

export interface OpsPlan {
  ok: boolean; blockers: string[]; warnings: string[];
  students: unknown[]; reason?: string;
}

export interface AdminOverview {
  window: { from: string; to: string; today: string };
  students: number; activeEnrollments: number;
  payments: {
    byStatus: { status: string; n: number; amount: number; paid: number }[];
    outstandingBdt: number; collectedBdt: number;
  };
  attendance: { status: string; n: number }[];
  requests: { absence: { status: string; n: number }[]; backup: { status: string; n: number }[] };
  support: { status: string; n: number }[];
  plan: { key: string; name: string; priceBdt: number | null; studentLimit: number | null } | null;
  costs: { totalBdt: number; byCategory: { category: string; amount: number; n: number }[]; collectedInWindowBdt: number; netBdt: number; categories: string[] };
  owner: { workspace: string; username: string | null; email: string | null } | null;
  revenueNote: string;
}

export interface CostRow { id: number; incurredOn: string; category: string; amount: number; note: string | null }

export interface SupportTicket {
  id: number; subject: string; body: string; category: string; priority: string; status: string;
  resolution: string | null; createdAt: string;
}

/* ---------- hooks ---------- */

export const okasKeys = {
  dashboard: (status: string) => ["coaching", "okas", "dashboard", status] as const,
  quick: (id: number) => ["coaching", "okas", "quick", id] as const,
  full: (id: number) => ["coaching", "okas", "full", id] as const,
  tiers: ["coaching", "okas", "tiers"] as const,
  roster: (batchId: number) => ["coaching", "okas", "roster", batchId] as const,
  absences: (status: string) => ["coaching", "okas", "absences", status] as const,
  backups: (status: string) => ["coaching", "okas", "backups", status] as const,
  admin: ["coaching", "okas", "admin"] as const,
  support: ["coaching", "okas", "support"] as const,
};

export function useOkasDashboard(status: "active" | "archived" = "active") {
  return useQuery({
    queryKey: okasKeys.dashboard(status),
    queryFn: () =>
      coachingFetch<{ today: string; batches: BatchCardRow[] }>(`/dashboard/batches?status=${status}`),
  });
}

export function useQuickView(id: number | null) {
  return useQuery({
    queryKey: okasKeys.quick(id ?? 0),
    enabled: id != null,
    queryFn: () => coachingFetch<QuickView>(`/students/${id}/quick-view`),
  });
}

export function useStudent360(id: number | null) {
  return useQuery({
    queryKey: okasKeys.full(id ?? 0),
    enabled: id != null,
    queryFn: () => coachingFetch<Student360>(`/students/${id}/full`),
  });
}

export function useRoster(batchId: number) {
  return useQuery({
    queryKey: okasKeys.roster(batchId),
    queryFn: () => coachingFetch<Roster>(`/batches/${batchId}/roster`),
  });
}

/** Students of the workspace (including not-yet-enrolled ones) for the "enroll existing student" picker. */
export function useStudentSearch(search: string, enabled: boolean) {
  return useQuery({
    queryKey: ["coaching", "okas", "student-search", search],
    enabled,
    queryFn: () => coachingFetch<{ students: { id: number; fullName: string; nickname: string | null; schoolCollege: string | null; guardianPhone: string | null; batches: { batchId: number; batchName: string }[] }[] }>(
      `/students?enrolled=any&limit=20&search=${encodeURIComponent(search)}`,
    ),
  });
}

export function useEnrollExisting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ studentId, batchId }: { studentId: number; batchId: number }) =>
      coachingFetch<{ enrollmentId: number }>(`/students/${studentId}/enrollments`, { method: "POST", body: JSON.stringify({ batchId }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching"] }),
  });
}

export function usePlanTiers() {
  return useQuery({
    queryKey: okasKeys.tiers,
    queryFn: () => coachingFetch<{ tiers: PlanTier[]; canAdjust?: boolean }>("/plans/tiers"),
  });
}

export function useUpdatePlanTier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, priceBdt, studentLimit }: { key: string; priceBdt: number | null; studentLimit: number | null }) =>
      coachingFetch<{ override?: unknown; cleared?: boolean }>(`/plans/tiers/${key}`, {
        method: "PUT",
        body: JSON.stringify({ priceBdt, studentLimit }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: okasKeys.tiers });
      void qc.invalidateQueries({ queryKey: okasKeys.admin });
    },
  });
}

/* merge + migrate: preview first (no rows touched), then an explicit confirm. */

export function useMergePreview() {
  return useMutation({
    mutationFn: (v: { targetBatchId: number; sourceBatchIds: number[] }) =>
      coachingFetch<MergePreview>("/batches/merge/preview", { method: "POST", body: JSON.stringify(v) }),
  });
}

export function useMergeApply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { targetBatchId: number; sourceBatchIds: number[]; archiveSources: boolean }) =>
      coachingFetch<{ merged: true; moved: number; duplicatesRetired: number; archived: number[] }>(
        "/batches/merge", { method: "POST", body: JSON.stringify({ ...v, confirm: true }) },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching"] }),
  });
}

export function useMigratePreview() {
  return useMutation({
    mutationFn: async (v: { studentIds: number[]; targetBatchId: number; fromBatchId?: number | null }) => {
      const results = await Promise.all(v.studentIds.map(async (studentId) => ({
        studentId,
        res: await coachingFetch<MigratePreview>(`/students/${studentId}/migrate`, {
          method: "POST",
          body: JSON.stringify({ targetBatchId: v.targetBatchId, fromBatchId: v.fromBatchId ?? undefined, preview: true }),
        }),
      })));
      const target = results[0]?.res.target ?? null;
      const blocked = results.filter((r) => !r.res.verdict.ok);
      // Capacity is checked per student against the same count, so re-check the batch total here.
      const free = target ? target.capacity - target.active : null;
      const movable = results.length - blocked.filter((b) => b.res.verdict.reason === "already_enrolled").length;
      const overflow = free != null && target && target.capacity > 0 ? Math.max(0, movable - free) : 0;
      return { results, target, blocked, overflow, ok: blocked.length === 0 && overflow === 0 };
    },
  });
}

export function useMigrateApply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { studentIds: number[]; targetBatchId: number; fromBatchId?: number | null }) => {
      let moved = 0;
      for (const id of v.studentIds) {
        await coachingFetch(`/students/${id}/migrate`, {
          method: "POST",
          body: JSON.stringify({ targetBatchId: v.targetBatchId, fromBatchId: v.fromBatchId ?? undefined }),
        });
        moved += 1;
      }
      return { moved };
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching"] }),
  });
}

/* absence + backup requests */

export function useAbsenceRequests(status?: string) {
  return useQuery({
    queryKey: okasKeys.absences(status ?? "all"),
    queryFn: () => coachingFetch<{ requests: AbsenceRequestRow[] }>(`/absence-requests${status ? `?status=${status}` : ""}`),
  });
}

export function useCreateAbsenceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { studentId: number; batchId?: number | null; fromDate: string; toDate: string; reason?: string }) =>
      coachingFetch<{ request: AbsenceRequestRow }>("/absence-requests", { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching", "okas"] }),
  });
}

export function useDecideAbsenceRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: "approve" | "reject"; note?: string }) =>
      coachingFetch<{ request: AbsenceRequestRow }>(`/absence-requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, decisionNote: note }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching", "okas"] }),
  });
}

export function useBackupRequests(status?: string) {
  return useQuery({
    queryKey: okasKeys.backups(status ?? "all"),
    queryFn: () => coachingFetch<{ requests: BackupRequestRow[] }>(`/backup-requests${status ? `?status=${status}` : ""}`),
  });
}

export function useCreateBackupRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { studentId: number; batchId?: number | null; missedSessionId?: number | null; requestedFor?: string; reason?: string }) =>
      coachingFetch<{ request: BackupRequestRow }>("/backup-requests", { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching", "okas"] }),
  });
}

export function useDecideBackupRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, note }: { id: number; action: "approve" | "reject"; note?: string }) =>
      coachingFetch<{ request: BackupRequestRow }>(`/backup-requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ action, decisionNote: note }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching", "okas"] }),
  });
}

/* admin portal */

const isoDay = (offset: number) => new Date(Date.now() + 6 * 3600e3 - offset * 864e5).toISOString().slice(0, 10);

export function useAdminOverview(days = 30) {
  return useQuery({
    queryKey: [...okasKeys.admin, days] as const,
    queryFn: () => coachingFetch<AdminOverview>(`/admin/overview?from=${isoDay(days - 1)}&to=${isoDay(0)}`),
  });
}

export function useCosts(days = 30) {
  return useQuery({
    queryKey: ["coaching", "okas", "costs", days] as const,
    queryFn: () => coachingFetch<{ costs: CostRow[] }>(`/admin/costs?from=${isoDay(days - 1)}&to=${isoDay(0)}`),
  });
}

export function useAddCost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { incurredOn: string; category: string; amount: number; note?: string }) =>
      coachingFetch<{ id: number }>("/admin/costs", { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["coaching", "okas", "costs"] }); void qc.invalidateQueries({ queryKey: okasKeys.admin }); },
  });
}

export function useDeleteCost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: boolean }>(`/admin/costs/${id}`, { method: "DELETE" }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["coaching", "okas", "costs"] }); void qc.invalidateQueries({ queryKey: okasKeys.admin }); },
  });
}

export function useSupportTickets() {
  return useQuery({
    queryKey: okasKeys.support,
    queryFn: () => coachingFetch<{ tickets: SupportTicket[] }>("/admin/support"),
  });
}

export function useUpdateSupportTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, resolution }: { id: number; action: "close" | "reopen" | "resolve"; resolution?: string }) =>
      coachingFetch<{ ticket: SupportTicket }>(`/admin/support/${id}`, { method: "PATCH", body: JSON.stringify({ action, resolution }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: okasKeys.support }),
  });
}

// --- teachers & subscription orders ----------------------------------------
export type TeacherRow = {
  id: number; fullName: string; phone: string | null; email: string | null; subjects: string | null;
  monthlyPay: number; joinedOn: string | null; status: "active" | "inactive"; note: string | null;
  batches: { id: number; name: string }[];
};
export type TeacherInput = Partial<Omit<TeacherRow, "id" | "batches" | "monthlyPay">> & { fullName: string; monthlyPay: number | string };
export type OrderRow = {
  id: number; planKey: string; amount: number; status: "pending" | "paid" | "cancelled";
  orderedOn: string; paidOn: string | null; note: string | null; teacherId: number | null; teacherName: string | null;
};

const teacherKey = ["coaching", "okas", "teachers"] as const;
const orderKey = ["coaching", "okas", "orders"] as const;

export function useTeachers() {
  return useQuery({ queryKey: teacherKey, queryFn: () => coachingFetch<{ teachers: TeacherRow[]; payroll: number }>("/teachers") });
}
/** Create returns the new id, update returns ok; callers should not have to branch on a union. */
export type SaveTeacherResult = { ok?: boolean; id?: number };

export function useSaveTeacher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: number; body: TeacherInput }): Promise<SaveTeacherResult> =>
      v.id
        ? coachingFetch<{ ok: boolean }>(`/teachers/${v.id}`, { method: "PUT", body: JSON.stringify(v.body) })
        : coachingFetch<{ id: number }>("/teachers", { method: "POST", body: JSON.stringify(v.body) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: teacherKey }); },
  });
}
export function useDeleteTeacher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: boolean }>(`/teachers/${id}`, { method: "DELETE" }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: teacherKey }); },
  });
}
export function useAssignTeacherBatches() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; batchIds: number[] }) =>
      coachingFetch<{ ok: boolean }>(`/teachers/${v.id}/batches`, { method: "PUT", body: JSON.stringify({ batchIds: v.batchIds }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: teacherKey }); },
  });
}
export function useOrders() {
  return useQuery({ queryKey: orderKey, queryFn: () => coachingFetch<{ orders: OrderRow[] }>("/admin/orders") });
}
export function useAddOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { planKey: string; amount: number; teacherId?: number | null; note?: string }) =>
      coachingFetch<{ id: number }>("/admin/orders", { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: orderKey }); },
  });
}
export function useSetOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; status: OrderRow["status"] }) =>
      coachingFetch<{ ok: boolean }>(`/admin/orders/${v.id}`, { method: "PATCH", body: JSON.stringify({ status: v.status }) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: orderKey }); },
  });
}

export interface GuardianRow {
  phone: string; name: string | null; relation: string; whatsappOptIn: boolean; dueBdt: number;
  students: { id: number; fullName: string; dueBdt: number; batches: { id: number; name: string }[] }[];
}
export interface GuardianDirectory {
  guardians: GuardianRow[];
  withoutGuardian: { id: number; fullName: string }[];
  totals: { guardians: number; withDue: number; whatsappOff: number; withoutGuardian: number };
}
export function useGuardianDirectory() {
  return useQuery({
    queryKey: ["coaching", "okas", "guardians"],
    queryFn: () => coachingFetch<GuardianDirectory>("/guardians"),
  });
}

// --- hierarchy pages: teacher → students, guardian → students -----------------
// Shapes mirror the server rollups; `totals` comes from packages/coaching-core so the
// numbers on the page and the numbers on each card are computed the same way.

export interface RollupTotals {
  students: number; dueBdt: number; dueStudents: number;
  avgAbsencePct: number; avgTestPct: number | null; atRisk: number;
}
export type TeacherTotals = RollupTotals & { batches: number };

export interface PersonStudentRow {
  studentId: number; fullName: string; nickname: string | null; schoolCollege: string | null;
  batches: { id: number; name: string }[];
  absenceRatePct: number; dueBdt: number; testPct: number | null;
  guardians?: Guardian[];
}
export interface TeacherStudents {
  teacher: TeacherRow;
  batches: { id: number; name: string; subject: string | null; classLevel: string | null; capacity: number; status: string; studentCount: number }[];
  students: PersonStudentRow[];
  totals: TeacherTotals;
}

export function useTeacherStudents(id: number | null) {
  return useQuery({
    queryKey: ["coaching", "okas", "teacher-students", id ?? 0],
    enabled: id != null,
    queryFn: () => coachingFetch<TeacherStudents>(`/teachers/${id}/students`),
  });
}

export interface GuardianStudentRow extends Omit<PersonStudentRow, "guardians"> { relation: string }
export interface GuardianPayment {
  id: number; studentId: number; amount: number; method: string; status: string;
  period: string; claimedAt: string; verifiedAt: string | null;
}
export interface GuardianDetail {
  guardian: {
    phone: string; name: string | null; relation: string; whatsappOptIn: boolean;
    links: { id: number; studentId: number; name: string | null; relation: string }[];
  };
  students: GuardianStudentRow[];
  payments: GuardianPayment[];
  totals: RollupTotals;
}

export function useGuardianDetail(phone: string | null) {
  return useQuery({
    queryKey: ["coaching", "okas", "guardian", phone ?? ""],
    enabled: !!phone,
    queryFn: () => coachingFetch<GuardianDetail>(`/guardians/${encodeURIComponent(phone || "")}`),
  });
}
