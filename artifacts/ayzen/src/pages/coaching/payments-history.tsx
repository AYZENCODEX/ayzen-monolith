import { useEffect, useState } from "react";
import { Link } from "wouter";
import { monthLabel, taka } from "@/components/coaching/payment-parts";
import { usePaymentHistory, type PaymentRow } from "@/lib/coaching-payments-api";
import { Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Select, Text } from "@/components/coaching/okas/form";

const PAGE = 25;
const TONE = { verified: "good", claimed: "warn", rejected: "danger" } as const;
const LABEL = { verified: "Received", claimed: "Awaiting verify", rejected: "Rejected" } as const;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" });

function Row({ p }: { p: PaymentRow }) {
  return (
    <div className="okas-table-row" data-cols="history">
      <span><Link href={`/coaching/students/view/${p.studentId}`} style={{ fontWeight: 600 }}>{p.fullName}</Link><em className="okas-hint" style={{ display: "block" }}>{p.batchName} · {monthLabel(p.period)}</em></span>
      <span>{taka(p.amount)}</span>
      <span style={{ textTransform: "capitalize" }}>{p.method}{p.source !== "manual" ? ` · ${p.source}` : ""}</span>
      <span><Pill tone={TONE[p.status]}>{LABEL[p.status]}</Pill>{p.rejectReason && <em className="okas-hint" style={{ display: "block" }}>{p.rejectReason}</em>}</span>
      <span className="okas-hint">{when(p.verifiedAt ?? p.claimedAt)}</span>
    </div>
  );
}

export default function PaymentsHistory() {
  const [status, setStatus] = useState("all");
  const [method, setMethod] = useState("all");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const { data, isLoading, isError, refetch, isPlaceholderData } = usePaymentHistory({ status, method, q, offset, limit: PAGE });

  useEffect(() => {
    const t = setTimeout(() => { setQ(input.trim()); setOffset(0); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  return (
    <>
      <PageHead eyebrow="Payments" title="Payment history" sub="Every payment received, claimed or rejected, newest first." />
      <div className="okas-toolbar">
        <div className="okas-search" style={{ flex: 1, minWidth: 180 }}>
          <Text id="ph-q" ariaLabel="Search students" value={input} onChange={setInput} placeholder="Search student name" />
        </div>
        <Select id="ph-status" ariaLabel="Status" value={status} onChange={(v) => { setStatus(v); setOffset(0); }}>
          <option value="all">All statuses</option>
          <option value="verified">Received</option>
          <option value="claimed">Awaiting verify</option>
          <option value="rejected">Rejected</option>
        </Select>
        <Select id="ph-method" ariaLabel="Method" value={method} onChange={(v) => { setMethod(v); setOffset(0); }}>
          <option value="all">All methods</option>
          <option value="cash">Cash</option>
          <option value="gateway">Gateway</option>
        </Select>
      </div>
      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load payment history.</ErrorNote>}
      {data && (data.total === 0 ? (
        <Empty title="No payments yet">Payments will appear here as soon as one is received or claimed.</Empty>
      ) : (
        <div style={{ opacity: isPlaceholderData ? 0.6 : 1 }}>
          <div className="okas-table">
            <div className="okas-table-head" data-cols="history"><span>Student</span><span>Amount</span><span>Method</span><span>Status</span><span>When</span></div>
            {data.payments.map((p) => <Row key={p.id} p={p} />)}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
            <span className="okas-hint">{offset + 1}-{Math.min(offset + PAGE, data.total)} of {data.total}</span>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="okas-btn" data-size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>
              <button className="okas-btn" data-size="sm" disabled={offset + PAGE >= data.total} onClick={() => setOffset(offset + PAGE)}>Next</button>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
