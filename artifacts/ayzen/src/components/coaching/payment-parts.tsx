import { Link } from "wouter";
import type { InvoiceDisplayStatus, InvoiceSummary } from "@ayzen/coaching-core";
import { CoachingApiError } from "@/lib/coaching-api";
import { useInvoiceAction, type InvoiceItem } from "@/lib/coaching-payments-api";
import { Pill, prettyPhone } from "@/components/coaching/okas/ui";

export const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

export const monthLabel = (period: string) =>
  new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export const dueText = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const BADGE: Record<InvoiceDisplayStatus, { label: string; tone: "muted" | "danger" | "warn" | "good" | "violet" }> = {
  pending: { label: "Pending", tone: "muted" },
  overdue: { label: "Overdue", tone: "danger" },
  claimed: { label: "Awaiting verify", tone: "warn" },
  paid: { label: "Paid", tone: "good" },
  rejected: { label: "Claim rejected", tone: "danger" },
  void: { label: "Cancelled", tone: "muted" },
};

export function StatusBadge({ display }: { display: InvoiceDisplayStatus }) {
  const b = BADGE[display];
  return <Pill tone={b.tone} dot={display === "overdue" || display === "claimed"}>{b.label}</Pill>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "bad" }) {
  return (
    <div className="okas-stat">
      <div className="okas-stat-label">{label}</div>
      <div className="okas-stat-value" data-tone={tone === "bad" ? "danger" : undefined}>{value}</div>
      {hint && <div className="okas-stat-hint">{hint}</div>}
    </div>
  );
}

export function SummaryStrip({ s }: { s: InvoiceSummary }) {
  return (
    <div className="okas-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
      <Stat label="Billed" value={taka(s.billed)} hint={`${s.count} invoices`} />
      <Stat label="Collected" value={taka(s.paid)} hint={`${s.collectionPct}%`} />
      <Stat label="Still to collect" value={taka(s.outstanding)} hint={s.claimedCount ? `${s.claimedCount} awaiting verify` : `${s.outstandingCount} invoices`} />
      <Stat label="Overdue" value={taka(s.overdue)} hint={`${s.overdueCount} invoices`} tone={s.overdueCount ? "bad" : undefined} />
    </div>
  );
}

export function PhoneLink({ phone }: { phone: string | null }) {
  if (!phone) return <span className="okas-hint">No phone</span>;
  return <a href={`tel:${phone}`} className="okas-link" style={{ textDecoration: "none" }}>{prettyPhone(phone)}</a>;
}

export function lateText(inv: Pick<InvoiceItem, "daysLate" | "status">): string | null {
  if (inv.daysLate <= 0 || inv.status === "paid" || inv.status === "void") return null;
  return `${inv.daysLate} ${inv.daysLate === 1 ? "day" : "days"} late`;
}

const BTN = "okas-btn";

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
    return <Link href="/coaching/payments/verify" className={BTN} data-size="sm">Review claim</Link>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button className={BTN} data-variant="primary" data-size="sm" disabled={act.isPending}
          onClick={() => run("mark-paid", `Mark ${taka(inv.amount)} from ${who} as received in cash?`)}>Mark paid (cash)</button>
        <button className={BTN} data-size="sm" disabled={act.isPending}
          onClick={() => run("claim", `Record that the guardian says they paid ${taka(inv.amount)} for ${who}? You will confirm it later on Verify Requests.`)}>Guardian says paid</button>
        <button className={BTN} data-size="sm" data-variant="ghost" disabled={act.isPending}
          onClick={() => run("void", `Cancel this invoice for ${who}? It will no longer count as owed.`)}>Cancel invoice</button>
      </div>
      {act.isError && <p role="alert" className="okas-err">{(act.error as CoachingApiError).message}</p>}
    </div>
  );
}
