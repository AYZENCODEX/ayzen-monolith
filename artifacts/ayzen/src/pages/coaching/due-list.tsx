import { useEffect, useState } from "react";
import { Link } from "wouter";
import { InvoiceActions, PhoneLink, StatusBadge, SummaryStrip, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, Seg } from "@/components/coaching/okas/ui";
import { useBatches } from "@/lib/coaching-api";
import { useDueList, type InvoiceItem } from "@/lib/coaching-payments-api";

function Row({ inv }: { inv: InvoiceItem }) {
  const late = lateText(inv);
  return (
    <div className="okas-row" style={{ alignItems: "flex-start", gap: 14 }}>
      <Av name={inv.fullName} id={inv.studentId} />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
          <div style={{ minWidth: 0 }}>
            <Link href={`/coaching/students/view/${inv.studentId}`} style={{ fontWeight: 600 }}>{inv.fullName}</Link>
            {inv.nickname && <span className="okas-hint"> ({inv.nickname})</span>}
            <div className="okas-hint">{inv.batchName} · {monthLabel(inv.period)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontWeight: 650, fontSize: 15 }}>{taka(inv.amount)}</div>
            <div className="okas-hint">due {dueText(inv.dueAt)}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <StatusBadge display={inv.display} />
          {late && <Pill tone="danger" dot>{late}</Pill>}
          <PhoneLink phone={inv.phone} />
        </div>
        <InvoiceActions inv={inv} />
      </div>
    </div>
  );
}

export default function DueList() {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [scope, setScope] = useState<"overdue" | "all">("overdue");
  const batches = useBatches("all");
  const { data, isLoading, isError, refetch, isPlaceholderData } = useDueList({ batchId, q, scope });

  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  return (
    <>
      <PageHead eyebrow="Payments" title="Due list" sub="Who still owes this month, oldest first." />
      <div className="okas-toolbar">
        <input aria-label="Search students" className="okas-search" placeholder="Search name, nickname or phone" value={input} onChange={(e) => setInput(e.target.value)} />
        <select aria-label="Filter by batch" className="okas-input" style={{ width: "auto", minWidth: 160 }} value={batchId ?? ""} onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === "archived" ? " (archived)" : ""}</option>)}
        </select>
        <Seg
          options={[{ key: "overdue" as const, label: "Overdue" }, { key: "all" as const, label: "All unpaid" }]}
          value={scope}
          onChange={(v) => setScope(v as "all" | "overdue")}
        />
      </div>

      <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 14, opacity: isPlaceholderData ? 0.6 : 1 }}>
        {isLoading && <Loading rows={4} />}
        {isError && <ErrorNote onRetry={() => refetch()}>Could not load the due list.</ErrorNote>}
        {data && (
          <>
            <SummaryStrip s={data.summary} />
            {data.invoices.length === 0 ? (
              <Empty title={q || batchId ? "No unpaid invoices match these filters" : scope === "overdue" ? "Nobody is overdue" : "Nothing is unpaid"}
                action={!q && !batchId && scope === "overdue" ? <button className="okas-btn" onClick={() => setScope("all")}>Show all unpaid</button> : undefined}>
                {scope === "overdue" ? "Every invoice is either paid or not due yet." : "All invoice for the current month are settled."}
              </Empty>
            ) : (
              <div className="okas-card" data-flush="false">
                {data.invoices.map((inv) => <Row key={inv.id} inv={inv} />)}
              </div>
            )}
            {data.truncated && <p className="okas-hint">Showing the oldest 2,000 invoices. Filter by batch to see the rest.</p>}
          </>
        )}
      </div>
    </>
  );
}
