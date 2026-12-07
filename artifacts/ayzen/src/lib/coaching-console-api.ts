import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";

/** Phase 8/9 client: teacher subscription + bills, notes, and the privacy console. */

const KEY = ["coaching", "phase89"] as const;

/* ---------------- subscription ---------------- */

export type AlertKind = "payment" | "schedule" | "absence" | "test";

export interface Quote {
  baseBdt: number;
  extraBdt: number;
  totalBdt: number;
  extraStudents: number;
  sortable?: boolean;
}

/** One Okas plan as the subscription screen receives it (catalog + tier row + workspace override, resolved). */
export interface Plan {
  key: string;
  name: string;
  family: "lite" | "go" | "xp" | "hexa" | "corpo";
  variant: "base" | "plus" | "premium";
  sortOrder: number;
  priceBdt: number | null;
  priceLabel: string | null;
  studentLimit: number | null;
  minStudents: number;
  overagePerStudentBdt: number;
  contactOnly: boolean;
  alerts: AlertKind[];
  unlimitedAlerts: boolean;
  personalAssistant: boolean;
  paymentCalls: boolean;
  tagline: string;
  priceSource: "catalog" | "override" | "unset";
  limitSource: "catalog" | "override" | "unset";
  quote: Quote | null;
}

export interface Bill {
  id: number;
  periodStart: string;
  periodEnd: string;
  studentCount: number;
  baseBdt: number;
  extraBdt: number;
  totalBdt: number;
  status: "due" | "paid" | "void";
  dueOn: string | null;
  paidAt: string | null;
  note: string | null;
}

export interface SubscriptionRow {
  id: number;
  planKey: string;
  status: string;
  periodStart: string;
  periodEnd: string;
  studentsBilled: number;
  amountBdt: number;
}

export interface UpgradeHint {
  planKey: string;
  totalBdt: number | null;
  savesBdt: number | null;
  reason: "cheaper_than_overage" | "above_hexa";
}

export interface SubscriptionView {
  plans: Plan[];
  overagePerStudentBdt: number;
  planKey: string;
  plan: Plan | null;
  subscription: SubscriptionRow | null;
  studentCount: number;
  quote: Quote | null;
  upgrade: UpgradeHint | null;
  nearLimit: boolean;
  canEnrollMore: boolean;
  lapsed: boolean;
  periodEnd: string | null;
  messages: { lapsed: boolean; cap: number | null; used: number; unlimited: boolean };
  bills: Bill[];
}

export function useSubscription() {
  return useQuery({
    queryKey: [...KEY, "subscription"],
    queryFn: () => coachingFetch<SubscriptionView>("/subscription"),
  });
}

export function useChangePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (planKey: string) =>
      coachingFetch<{ subscription: SubscriptionRow; changed: boolean }>("/subscription", {
        method: "POST",
        body: JSON.stringify({ planKey }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...KEY, "subscription"] });
      void qc.invalidateQueries({ queryKey: ["coaching", "bills"] });
    },
  });
}

export function useGenerateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => coachingFetch<{ bill: Bill }>("/bills/generate", { method: "POST", body: "{}" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "subscription"] }),
  });
}

export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: number; note?: string }) =>
      coachingFetch<{ bill: Bill }>(`/bills/${args.id}/pay`, {
        method: "POST",
        body: JSON.stringify({ note: args.note ?? "" }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "subscription"] }),
  });
}

/* ---------------- notes ---------------- */

export interface NoteRow {
  id: number;
  body: string;
  batchId: number | null;
  studentId: number | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export function useNotes(params: { q: string; batchId?: number; studentId?: number }) {
  return useQuery({
    queryKey: [...KEY, "notes", params.q, params.batchId ?? 0, params.studentId ?? 0],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (params.q.trim()) qs.set("q", params.q.trim());
      if (params.batchId) qs.set("batchId", String(params.batchId));
      if (params.studentId) qs.set("studentId", String(params.studentId));
      return (await coachingFetch<{ notes: NoteRow[] }>(`/notes${qs.toString() ? `?${qs}` : ""}`)).notes;
    },
    placeholderData: keepPreviousData,
  });
}

export function useCreateNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; batchId?: number | null; studentId?: number | null; pinned?: boolean }) =>
      coachingFetch<{ note: NoteRow }>("/notes", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "notes"] }),
  });
}

export function useUpdateNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: number; body?: string; pinned?: boolean }) =>
      coachingFetch<{ note: NoteRow }>(`/notes/${args.id}`, {
        method: "PATCH",
        body: JSON.stringify({ body: args.body, pinned: args.pinned }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "notes"] }),
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => coachingFetch<{ ok: true }>(`/notes/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "notes"] }),
  });
}

/* ---------------- privacy ---------------- */

export interface ConsentRow {
  guardian_id: number;
  name: string;
  phone: string;
  student_id: number | null;
  status: "opted_in" | "opted_out";
  source: string | null;
  note: string | null;
  updated_at: string | null;
}

export interface DataRequestRow {
  id: number;
  student_id: number;
  student_name: string | null;
  kind: "export" | "delete";
  status: "pending" | "completed" | "rejected";
  note: string | null;
  requested_at: string;
  completed_at: string | null;
}

export interface AuditRow {
  id: number;
  action: string;
  entity: string | null;
  entity_id: number | null;
  actor_user_id: string | null;
  created_at: string;
  meta: unknown;
}

export function useConsents() {
  return useQuery({
    queryKey: [...KEY, "consents"],
    queryFn: async () => (await coachingFetch<{ consents: ConsentRow[] }>("/privacy/consents")).consents,
  });
}

export function useSetConsent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { guardianId: number; status: "opted_in" | "opted_out"; note?: string }) =>
      coachingFetch<{ consent: unknown }>("/privacy/consents", {
        method: "POST",
        body: JSON.stringify({ guardianId: args.guardianId, status: args.status, note: args.note ?? "" }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "consents"] }),
  });
}

export function useDataRequests() {
  return useQuery({
    queryKey: [...KEY, "requests"],
    queryFn: async () => (await coachingFetch<{ requests: DataRequestRow[] }>("/privacy/requests")).requests,
  });
}

export function useCreateDataRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { studentId: number; kind: "export" | "delete"; note?: string }) =>
      coachingFetch<{ request: DataRequestRow }>("/privacy/requests", {
        method: "POST",
        body: JSON.stringify({ studentId: args.studentId, kind: args.kind, note: args.note ?? "" }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "requests"] }),
  });
}

export function useCompleteDataRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: number; note?: string }) =>
      coachingFetch<{ request: DataRequestRow }>(`/privacy/requests/${args.id}/complete`, {
        method: "POST",
        body: JSON.stringify({ note: args.note ?? "" }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "requests"] }),
  });
}

export function useAuditLog() {
  return useQuery({
    queryKey: [...KEY, "audit"],
    queryFn: async () => (await coachingFetch<{ entries: AuditRow[] }>("/privacy/audit")).entries,
  });
}
