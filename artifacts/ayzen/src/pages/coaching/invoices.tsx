import { useEffect, useState } from "react";
import { Link } from "wouter";
import { StatusBadge, InvoiceActions, SummaryStrip, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { useBatches } from "@/lib/coaching-api";
import { useInvoices, usePaymentsOverview, type InvoiceItem } from "@/lib/coaching-payments-api";

const PAGE = 25;
const paidOn = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
const STATUSES: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "overdue", label: "Overdue" },
  { key: "claimed", label: "Awaiting verify" },
  { key: "paid", label: "Paid" },
  { key: "rejected", label: "Rejected" },
  { key: "void", label: "Cancelled" },
];

function Row({ inv }: { inv: InvoiceItem }) {
  const late = lateText(inv);
  return (
    <li className="space-y-2 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            <Link href={`/coaching/students/view/${inv.studentId}`} className="underline-offset-2 hover:underline">{inv.fullName}</Link>
            {inv.nickname && <span className="ml-1 text-sm font-normal text-muted-foreground">({inv.nickname})</span>}
          </p>
          <p className="text-sm text-muted-foreground">{inv.batchName} · {monthLabel(inv.period)} · {inv.number}</p>
        </div>
        <div className="text-right">
          <p className="font-semibold">{taka(inv.amount)}</p>
          <p className="text-xs text-muted-foreground">{inv.status === "paid" && inv.paidAt ? `Paid ${paidOn(inv.paidAt)}` : `Due ${dueText(inv.dueAt)}`}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge display={inv.display} />
        {late && <span className="font-medium text-red-600 dark:text-red-400">{late}</span>}
      </div>
      <InvoiceActions inv={inv} />
    </li>
  );
}

export default function Invoices() {
  // ?batchId= comes from the "Invoices" button on a Payment Batch card
  const initialBatch = Number(new URLSearchParams(window.location.search).get("batchId")) || null;
  const [period, setPeriod] = useState<string>("current");
  const [status, setStatus] = useState("all");
  const [batchId, setBatchId] = useState<number | null>(initialBatch);
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const batches = useBatches("all");
  const overview = usePaymentsOverview(null); // only for the month list
  const { data, isLoading, isError, refetch, isPlaceholderData } = useInvoices({
    period: period === "current" ? null : period, status, batchId, q, offset, limit: PAGE,
  });

  useEffect(() => {
    const t = setTimeout(() => { setQ(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const inputCls = "rounded-md border bg-background px-3 py-2 text-sm";
  const total = data?.total ?? 0;
  const chip = (on: boolean) => `rounded-full border px-3 py-1 text-sm ${on ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search students" className={`${inputCls} min-w-0 flex-1`} placeholder="Search name, nickname or phone" value={input} onChange={(e) => setInput(e.target.value)} />
        <select aria-label="Month" className={inputCls} value={period} onChange={(e) => { setPeriod(e.target.value); setOffset(0); }}>
          <option value="current">This month</option>
          {(overview.data?.periods ?? []).slice(1).map((p) => <option key={p} value={p}>{monthLabel(p)}</option>)}
          <option value="all">All time</option>
        </select>
        <select aria-label="Filter by batch" className={inputCls} value={batchId ?? ""} onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOffset(0); }}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>)}
        </select>
      </div>
      <div role="group" aria-label="Invoice status" className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button key={s.key} type="button" aria-pressed={status === s.key} className={chip(status === s.key)} onClick={() => { setStatus(s.key); setOffset(0); }}>{s.label}</button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading invoices...</p>}
      {isError && <p className="text-sm text-red-500">Could not load invoices. <button className="underline" onClick={() => refetch()}>Retry</button></p>}

      {data && (
        <div className={`space-y-4 ${isPlaceholderData ? "opacity-60" : ""}`}>
          <SummaryStrip s={data.summary} />
          {total === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              {q || batchId || status !== "all" ? "No invoices match these filters." : <>No invoices yet. They are created automatically each night, or use <Link href="/coaching/payments" className="underline">Create invoices now</Link>.</>}
            </div>
          ) : (
            <>
              <ul className="divide-y rounded-lg border">{data.invoices.map((inv) => <Row key={inv.id} inv={inv} />)}</ul>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{offset + 1}-{Math.min(offset + PAGE, total)} of {total}</span>
                <div className="flex gap-2">
                  <button className="rounded-md border px-3 py-1.5 hover:bg-muted disabled:opacity-50" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
                  <button className="rounded-md border px-3 py-1.5 hover:bg-muted disabled:opacity-50" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
