import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InvoiceDisplayStatus, InvoiceStatus, InvoiceSummary } from "@ayzen/coaching-core";
import { coachingFetch } from "@/lib/coaching-api";

export interface ClaimInfo { paymentId: number; claimedAt: string; note: string | null; source: string }

export interface InvoiceItem {
  id: number;
  number: string;
  period: string;
  batchId: number;
  batchName: string;
  studentId: number;
  fullName: string;
  nickname: string | null;
  phone: string | null;
  amount: number;
  dueAt: string;
  status: InvoiceStatus;
  /** What to show: stored status, but "pending" past its due date reads "overdue". */
  display: InvoiceDisplayStatus;
  daysLate: number;
  paidAt: string | null;
  claim: ClaimInfo | null;
}

export interface ClaimItem extends InvoiceItem { paymentId: number; claimedAt: string; note: string | null; source: string }

export interface BatchCollection extends InvoiceSummary {
  id: number;
  name: string;
  status: "active" | "archived";
  monthlyFee: number;
  enrolled: number;
}

export interface PaymentsOverview {
  today: string;
  period: string;
  currentPeriod: string;
  periods: string[];
  dueDay: number;
  canGenerate: boolean;
  pendingClaims: number;
  totals: InvoiceSummary;
  batches: BatchCollection[];
}

const KEY = ["coaching", "payments"] as const;

export function usePaymentsOverview(period: string | null) {
  return useQuery({
    queryKey: [...KEY, "overview", period],
    queryFn: () => coachingFetch<PaymentsOverview>(`/payments/overview${period ? `?period=${period}` : ""}`),
    placeholderData: keepPreviousData,
  });
}

export interface DueQuery { batchId: number | null; q: string; scope: "overdue" | "all" }

export function useDueList(f: DueQuery) {
  const p = new URLSearchParams({ scope: f.scope });
  if (f.batchId) p.set("batchId", String(f.batchId));
  if (f.q) p.set("q", f.q);
  return useQuery({
    queryKey: [...KEY, "due", f.batchId, f.q, f.scope],
    queryFn: () => coachingFetch<{ today: string; scope: string; truncated: boolean; summary: InvoiceSummary; invoices: InvoiceItem[] }>(`/payments/due?${p}`),
    placeholderData: keepPreviousData,
  });
}

export interface InvoiceQuery { period: string | null; status: string; batchId: number | null; q: string; offset: number; limit: number }

export function useInvoices(f: InvoiceQuery) {
  const p = new URLSearchParams({ status: f.status, limit: String(f.limit), offset: String(f.offset) });
  if (f.period) p.set("period", f.period);
  if (f.batchId) p.set("batchId", String(f.batchId));
  if (f.q) p.set("q", f.q);
  return useQuery({
    queryKey: [...KEY, "invoices", f],
    queryFn: () => coachingFetch<{ today: string; period: string; total: number; limit: number; offset: number; summary: InvoiceSummary; invoices: InvoiceItem[] }>(`/invoices?${p}`),
    placeholderData: keepPreviousData,
  });
}

export function useClaims() {
  return useQuery({
    queryKey: [...KEY, "claims"],
    queryFn: () => coachingFetch<{ today: string; claims: ClaimItem[] }>("/payments/claims"),
  });
}

export function useGenerateInvoices() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => coachingFetch<{ period: string; created: number }>("/payments/generate", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSaveDueDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invoiceDueDay: number) =>
      coachingFetch<{ dueDay: number }>("/payments/settings", { method: "PUT", body: JSON.stringify({ invoiceDueDay }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export type InvoiceActionKind = "claim" | "mark-paid" | "void";

/** One mutation for the per-invoice actions: guardian claim, cash received, cancel invoice. */
export function useInvoiceAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: InvoiceActionKind; note?: string }) =>
      coachingFetch<{ invoice: { id: number; status: InvoiceStatus } }>(`/invoices/${v.id}/${v.action}`, {
        method: "POST", body: JSON.stringify({ note: v.note ?? "" }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReviewClaim() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { paymentId: number; action: "confirm" | "reject"; reason?: string }) =>
      coachingFetch<{ invoice: { id: number; status: InvoiceStatus } }>(`/payments/${v.paymentId}/${v.action}`, {
        method: "POST", body: JSON.stringify(v.action === "reject" ? { reason: v.reason ?? "" } : {}),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
