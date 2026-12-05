import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";

/* ---------- shared shapes (mirror artifacts/api-server/src/routes/coaching-ops.ts) ---------- */

export interface BatchCardRow {
  id: number; name: string; subject: string; classLevel: string;
  classDays: string[]; startTime: string; endTime: string; location: string | null;
  monthlyFee: number; capacity: number; enrolled: number; studentCount: number; seatsLeft: number;
  nextSessionDate: string | null; canMerge: boolean;
  status: string; fillRate: number; collectionRate: number | null;
  thisMonthDueBdt: number; archivedAt: string | null;
}

export interface DashboardHead {
  batches: BatchCardRow[];
  totals: {
    batches: number; students: number; seats: number; fillRate: number;
    dueBdt: number; thisMonthDueBdt: number; pendingClaims: number;
    pendingAbsences: number; pendingBackups: number;
  };
  byStatus: { active: number; archived: number };
  pending: { absences: number; backups: number };
}

export interface QuickView {
  student: {
    id: number; name: string; phone: string | null; studentCode: string | null;
    classLevel: string | null; institution: string | null; status: string;
  };
  batches: { id: number; name: string }[];
  guardian: { name: string; relation: string | null; phone: string; } | null;
  attendance: { present: number; absent: number; late: number; expected: number; absenceRate: number; records: number };
  payments: { dueBdt: number; status: string; nextDueDate: string | null };
  tests: { count: number; averagePct: number };
}

export interface Student360 {
  student: QuickView["student"] & { email: string | null; address: string | null; joinedAt: string | null };
  batches: { id: number; name: string }[];
  guardians: { id: number; name: string; relation: string | null; phone: string; }[];
  attendance: QuickView["attendance"];
  heatmap: { weeks: { date: string; status: string }[][]; from: string; to: string; legend: { present: number; late: number; absent: number } };
  payments: {
    outstandingBdt: number; status: string;
    invoices: { id: number; month: string; amount: number; status: string; dueAt: string | null; paidAt: string | null }[];
  };
  tests: {
    averagePct: number;
    results: { id: number; title: string; testDate: string | null; marks: number | null; total: number | null; pct: number | null }[];
  };
}

export interface PlanTier {
  key: string; name: string; priceBdt: number | null; priceLabel: string | null; studentLimit: number | null;
  basis: string | null; note: string | null;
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
  revenueNote: string;
}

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

export function usePlanTiers() {
  return useQuery({
    queryKey: okasKeys.tiers,
    queryFn: () => coachingFetch<{ tiers: PlanTier[] }>("/plans/tiers"),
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

/* merge + migrate: plan first (no rows touched), then an explicit confirm. */

export function useMergePlan() {
  return useMutation({
    mutationFn: (v: { targetBatchId: number; sourceBatchIds: number[] }) =>
      coachingFetch<{ plan: OpsPlan; target: { id: number; name: string; capacity: number; active: number } }>(
        "/batches/merge/preview",
        { method: "POST", body: JSON.stringify(v) },
      ),
  });
}

export function useMergeExecute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { targetBatchId: number; sourceBatchIds: number[]; archiveSources: boolean; allowCapacityOverflow: boolean }) =>
      coachingFetch<{ moved: number }>("/batches/merge", { method: "POST", body: JSON.stringify({ ...v, confirm: true }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["coaching"] }),
  });
}

export function useMigratePlan() {
  return useMutation({
    mutationFn: async (v: { studentIds: number[]; targetBatchId: number }) => {
      const results = await Promise.all(
        v.studentIds.map((id) =>
          coachingFetch<{ verdict: OpsPlan; target: { id: number; name: string } }>(`/students/${id}/migrate?preview=true`, {
            method: "POST",
            body: JSON.stringify({ targetBatchId: v.targetBatchId }),
          }),
        ),
      );
      const blocked = results.filter((r) => !r.verdict.ok);
      const plan: OpsPlan = {
        ok: blocked.length === 0,
        blockers: blocked.map((r) => r.verdict.reason ?? "blocked"),
        warnings: results.flatMap((r) => r.verdict.warnings ?? []),
        students: v.studentIds,
      };
      return { plan, target: results[0]?.target ?? null };
    },
  });
}

export function useMigrateExecute() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { studentIds: number[]; targetBatchId: number; allowCapacityOverflow: boolean }) => {
      let moved = 0;
      for (const id of v.studentIds) {
        await coachingFetch(`/students/${id}/migrate`, { method: "POST", body: JSON.stringify({ targetBatchId: v.targetBatchId }) });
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

export function useAdminOverview() {
  return useQuery({
    queryKey: okasKeys.admin,
    queryFn: () => coachingFetch<AdminOverview>("/admin/overview"),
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
