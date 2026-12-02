import { Link } from "wouter";
import type { InvoiceDisplayStatus, InvoiceSummary } from "@ayzen/coaching-core";
import { CoachingApiError } from "@/lib/coaching-api";
import { useInvoiceAction, type InvoiceItem } from "@/lib/coaching-payments-api";

export const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

export const monthLabel = (period: string) =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export const dueText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const BADGE: Record<InvoiceDisplayStatus, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-muted text-muted-foreground" },
  overdue: { label: "Overdue", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  claimed: { label: "Awaiting verify", cls: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
  paid: { label: "Paid", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  rejected: { label: "Claim rejected", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200" },
  void: { label: "Cancelled", cls: "bg-muted text-muted-foreground line-through" },
};

export function StatusBadge({ display }: { display: InvoiceDisplayStatus }) {
  const b = BADGE[display];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs ${b.cls}`}>{b.label}</span>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "bad" }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-xl font-semibold ${tone === "bad" ? "text-red-600 dark:text-red-400" : ""}`}>{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function SummaryStrip({ s }: { s: InvoiceSummary }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat label="Billed" value={taka(s.billed)} hint={`${s.count} invoices`} />
      <Stat label="Collected" value={taka(s.paid)} hint={`${s.collectionPct}%`} />
      <Stat label="Still to collect" value={taka(s.outstanding)} hint={s.claimedCount ? `${s.claimedCount} awaiting verify` : `${s.outstandingCount} invoices`} />
      <Stat label="Overdue" value={taka(s.overdue)} hint={`${s.overdueCount} invoices`} tone={s.overdueCount ? "bad" : undefined} />
    </div>
  );
}

export function PhoneLink({ phone }: { phone: string | null }) {
  if (!phone) return <span className="text-xs text-muted-foreground">No phone</span>;
  return <a href={`tel:${phone}`} className="text-sm underline-offset-2 hover:underline">{phone}</a>;
}

export function lateText(inv: Pick<InvoiceItem, "daysLate" | "status">): string | null {
  if (inv.daysLate <= 0 || inv.status === "paid" || inv.status === "void") return null;
  return `${inv.daysLate} ${inv.daysLate === 1 ? "day" : "days"} late`;
}

/**
 * Actions that fit an invoice's state: unpaid -> mark paid / guardian says paid / cancel; waiting -> go verify; paid or cancelled -> none.
 * The server re-checks the state, so a stale screen just gets a clear error.
 */
export function InvoiceActions({ inv }: { inv: InvoiceItem }) {
  const act = useInvoiceAction();
  const who = `${inv.fullName} (${inv.batchName}, ${inv.period})`;

  function run(action: "claim" | "mark-paid" | "void", question: string) {
    if (window.confirm(question)) act.mutate({ id: inv.id, action });
  }

  if (inv.status === "paid" || inv.status === "void") return null;
  if (inv.status === "claimed") {
    return <Link href="/coaching/payments/verify" className="inline-block rounded-md border px-3 py-1.5 text-sm hover:bg-muted">Review claim</Link>;
  }
  const btn = "rounded-md border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50";
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        <button className={`${btn} bg-primary text-primary-foreground hover:bg-primary/90`} disabled={act.isPending}
          onClick={() => run("mark-paid", `Mark ${taka(inv.amount)} from ${who} as received in cash?`)}>Mark paid (cash)</button>
        <button className={btn} disabled={act.isPending}
          onClick={() => run("claim", `Record that the guardian says they paid ${taka(inv.amount)} for ${who}? You will confirm it later on Verify Requests.`)}>Guardian says paid</button>
        <button className={btn} disabled={act.isPending}
          onClick={() => run("void", `Cancel this invoice for ${who}? It will no longer count as owed.`)}>Cancel invoice</button>
      </div>
      {act.isError && <p role="alert" className="text-xs text-red-500">{(act.error as CoachingApiError).message}</p>}
    </div>
  );
}
