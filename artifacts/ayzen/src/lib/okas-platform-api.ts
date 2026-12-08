import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coachingFetch } from "@/lib/coaching-api";
import { getApiBase } from "@/lib/api-base";
import { downloadCsv } from "@/lib/coaching-export";

/** Okas platform admin: the Okas team's cross-workspace view of its customers. Admin/dev only on the server. */

const KEY = ["okas-platform"] as const;
const P = "/platform";

export interface Overview {
  kpi: {
    customers: number; active: number; paused: number; lapsed: number; new30d: number; students: number;
    mrrBdt: number; billedThisMonth: number; collectedThisMonth: number; billsCollected: number; ordersCollected: number;
    outstandingBdt: number; dueBills: number; pendingOrdersBdt: number; pendingOrders: number; openTickets: number;
  };
  planMix: { planKey: string; planName: string; customers: number; mrrBdt: number }[];
  trend: { month: string; collectedBdt: number; newCustomers: number }[];
  attention: { id: number; name: string; ownerName: string; planKey: string; status: string; lapsed: boolean; periodEnd: string | null; dueBdt: number; openTickets: number; pendingOrders: number; students: number }[];
  upsell: { id: number; name: string; ownerName: string; planName: string; students: number; limit: number | null; usedPct: number | null }[];
}

export interface Customer {
  id: number; name: string; status: "active" | "paused"; planKey: string; createdAt: string;
  ownerId: number | null; ownerName: string | null; ownerEmail: string | null;
  students: number; members: number; mrrBdt: number | null; periodEnd: string | null; lapsed: boolean;
  dueBdt: number; pendingOrders: number; openTickets: number;
}

export interface CustomerDetail {
  customer: Customer;
  subscriptions: { id: number; planKey: string; status: string; periodStart: string; periodEnd: string; studentsBilled: number; amountBdt: number }[];
  bills: { id: number; periodStart: string; periodEnd: string; studentCount: number; baseBdt: number; extraBdt: number; totalBdt: number; status: "due" | "paid" | "void"; dueOn: string | null; paidAt: string | null; note: string | null }[];
  orders: { id: number; planKey: string; amount: number; status: string; orderedOn: string; paidOn: string | null; note: string | null; teacherId: number | null }[];
  members: { userId: number; role: string; name: string | null; email: string | null }[];
  tickets: { id: number; subject: string; category: string; priority: string; status: string; createdAt: string }[];
  notes: { id: number; body: string; createdAt: string; author: string | null }[];
  audit: { id: number; action: string; entity: string; meta: Record<string, unknown>; createdAt: string }[];
}

export interface PlatformOrder {
  id: number; workspaceId: number; workspaceName: string; ownerName: string | null; planKey: string; amount: number;
  status: "pending" | "paid" | "cancelled"; orderedOn: string; paidOn: string | null; note: string | null;
  teacherId: number | null; teacherName: string | null; ageDays: number;
}

export interface PlatformBill {
  id: number; workspaceId: number; workspaceName: string; periodStart: string; studentCount: number; totalBdt: number;
  status: "due" | "paid" | "void"; dueOn: string | null; paidAt: string | null; note: string | null;
}

export interface Revenue {
  months: number;
  series: { month: string; billedBdt: number; billsCollectedBdt: number; ordersCollectedBdt: number; collectedBdt: number; outstandingBdt: number }[];
  topCustomers: { id: number; name: string; ownerName: string | null; lifetimeBdt: number }[];
  byPlan: { planKey: string; planName: string; customers: number; mrrBdt: number }[];
}

export interface PlatformTicket {
  id: number; workspaceId: number; workspaceName: string; subject: string; body: string; category: string;
  priority: string; status: "open" | "pending" | "closed"; resolution: string | null; createdAt: string; closedAt: string | null;
}

export interface PlatformAuditEvent {
  id: number; workspaceId: number; workspaceName: string | null; action: string; entity: string; entityId: number | null;
  meta: Record<string, unknown>; actor: string | null; createdAt: string;
}

const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "" && v !== "all") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const useOverview = () => useQuery({ queryKey: [...KEY, "overview"], queryFn: () => coachingFetch<Overview>(`${P}/overview`) });

export const useCustomers = (f: { q?: string; status?: string; plan?: string; sort?: string; offset?: number }) =>
  useQuery({
    queryKey: [...KEY, "customers", f],
    queryFn: () => coachingFetch<{ customers: Customer[]; total: number; limit: number; offset: number }>(`${P}/customers${qs({ ...f, limit: 25 })}`),
    placeholderData: (prev) => prev,
  });

export const useCustomer = (id: number | null) =>
  useQuery({ queryKey: [...KEY, "customer", id], enabled: id != null, queryFn: () => coachingFetch<CustomerDetail>(`${P}/customers/${id}`) });

export const useOrders = (f: { status?: string; q?: string }) =>
  useQuery({ queryKey: [...KEY, "orders", f], queryFn: () => coachingFetch<{ orders: PlatformOrder[]; totals: { status: string; n: number; amountBdt: number }[] }>(`${P}/orders${qs(f)}`) });

export const useBills = (status?: string) =>
  useQuery({ queryKey: [...KEY, "bills", status], queryFn: () => coachingFetch<{ bills: PlatformBill[] }>(`${P}/bills${qs({ status })}`) });

export const useRevenue = (months: number) =>
  useQuery({ queryKey: [...KEY, "revenue", months], queryFn: () => coachingFetch<Revenue>(`${P}/revenue?months=${months}`) });

export const useSupport = (status?: string) =>
  useQuery({ queryKey: [...KEY, "support", status], queryFn: () => coachingFetch<{ tickets: PlatformTicket[] }>(`${P}/support${qs({ status })}`) });

export const useAudit = (platformOnly: boolean) =>
  useQuery({ queryKey: [...KEY, "audit", platformOnly], queryFn: () => coachingFetch<{ events: PlatformAuditEvent[] }>(`${P}/audit${qs({ scope: platformOnly ? "platform" : undefined })}`) });

/** One mutation factory: every change invalidates the whole platform cache so KPIs never go stale. */
function useAct<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
}
const send = (path: string, method: string, body?: unknown) =>
  coachingFetch<unknown>(`${P}${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export const useSetCustomerStatus = () => useAct((v: { id: number; status: "active" | "paused"; reason?: string }) => send(`/customers/${v.id}`, "PATCH", { status: v.status, reason: v.reason }));
export const useSetCustomerPlan = () => useAct((v: { id: number; planKey: string }) => send(`/customers/${v.id}/plan`, "POST", { planKey: v.planKey }));
export const useAddNote = () => useAct((v: { id: number; body: string }) => send(`/customers/${v.id}/notes`, "POST", { body: v.body }));
export const useDeleteNote = () => useAct((v: { id: number; noteId: number }) => send(`/customers/${v.id}/notes/${v.noteId}`, "DELETE"));
export const useCreateOrder = () => useAct((v: { workspaceId: number; planKey: string; amount?: number; note?: string }) => send("/orders", "POST", v));
export const useSetOrderStatus = () => useAct((v: { id: number; status: "pending" | "paid" | "cancelled" }) => send(`/orders/${v.id}`, "PATCH", { status: v.status }));
export const useSetBillStatus = () => useAct((v: { id: number; status: "paid" | "due" | "void"; note?: string }) => send(`/bills/${v.id}`, "PATCH", { status: v.status, note: v.note }));
export const useSetTicket = () => useAct((v: { id: number; status: "open" | "pending" | "closed"; resolution?: string }) => send(`/support/${v.id}`, "PATCH", { status: v.status, resolution: v.resolution }));

/** The CSV needs the bearer token, so it is fetched and saved as a blob rather than linked. */
export async function downloadRevenueCsv() {
  const token = localStorage.getItem("ayzen_token") ?? sessionStorage.getItem("ayzen_token") ?? "";
  const r = await fetch(`${getApiBase()}/api/coaching${P}/revenue.csv`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("Could not export revenue");
  downloadCsv(`okas-revenue-${new Date().toISOString().slice(0, 10)}.csv`, await r.text());
}
