import { useEffect, useState } from "react";
import { Link } from "wouter";
import { StatusBadge, InvoiceActions, SummaryStrip, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { useBatches } from "@/lib/coaching-api";
import { useInvoices, usePaymentsOverview, type InvoiceItem } from "@/lib/coaching-payments-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Select, Text } from "@/components/coaching/okas/form";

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
    <div className="okas-row" style={{ alignItems: "flex-start", gap: 14 }}>
      <Av name={inv.fullName} id={inv.studentId} />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <Link href={`/coaching/students/view/${inv.studentId}`} style={{ fontWeight: 600 }}>{inv.fullName}</Link>
            {inv.nickname && <span className="okas-hint"> ({inv.nickname})</span>}
            <div className="okas-hint">{inv.batchName} · {monthLabel(inv.period)} · {inv.number}</div>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <div style={{ fontWeight: 650 }}>{taka(inv.amount)}</div>
            <div className="okas-hint">{inv.status === "paid" && inv.paidAt ? `Paid ${paidOn(inv.paidAt)}` : `Due ${dueText(inv.dueAt)}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <StatusBadge display={inv.display} />
          {late && <Pill tone="danger" dot>{late}</Pill>}
        </div>
        <InvoiceActions inv={inv} />
      </div>
    </div>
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

  const total = data?.total ?? 0;

  return (
    <>
      <PageHead eyebrow="Payments" title="Invoices" sub="Every month of fee, per student, with its own status and reminders." />
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="okas-toolbar">
          <div className="okas-search" style={{ flex: 1, minWidth: 180 }}>
            <Text id="inv-q" ariaLabel="Search students" value={input} onChange={setInput} placeholder="Search name, nickname or phone" />
          </div>
          <Select id="inv-period" ariaLabel="Month" value={period} onChange={(v) => { setPeriod(v); setOffset(0); }}>
            <option value="current">This month</option>
            {(overview.data?.periods ?? []).slice(1).map((p) => <option key={p} value={p}>{monthLabel(p)}</option>)}
            <option value="all">All time</option>
          </Select>
          <Select id="inv-batch" ariaLabel="Filter by batch" value={String(batchId ?? "")} onChange={(v) => { setBatchId(v ? Number(v) : null); setOffset(0); }}>
            <option value="">All batches</option>
            {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>)}
          </Select>
        </div>

        <div role="group" aria-label="Invoice status" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {STATUSES.map((s) => (
            <button key={s.key} type="button" aria-pressed={status === s.key} className="okas-btn" data-size="sm"
              data-variant={status === s.key ? "primary" : "ghost"}
              onClick={() => { setStatus(s.key); setOffset(0); }}>{s.label}</button>
          ))}
        </div>

        {isLoading && <Loading rows={4} />}
        {isError && <ErrorNote onRetry={() => refetch()}>Could not load invoices.</ErrorNote>}

        {data && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, opacity: isPlaceholderData ? 0.6 : 1 }}>
            <SummaryStrip s={data.summary} />
            {total === 0 ? (
              <Empty title="No invoices here" action={<Link href="/coaching/payments" className="okas-btn">Create invoices now</Link>}>
                {q || batchId || status !== "all" ? "No invoices match these filters." : "Invoices are created automatically each night, or you can create them now."}
              </Empty>
            ) : (
              <>
                <div className="okas-card" data-flush="true">
                  {data.invoices.map((inv) => <Row key={inv.id} inv={inv} />)}
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span className="okas-hint">{offset + 1}-{Math.min(offset + PAGE, total)} of {total}</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button className="okas-btn" data-size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
                    <button className="okas-btn" data-size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
