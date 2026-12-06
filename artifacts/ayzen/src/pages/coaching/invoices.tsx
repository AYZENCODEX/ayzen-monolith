import { useEffect, useState } from "react";
import { Link } from "wouter";
import { StatusBadge, InvoiceActions, SummaryStrip, dueText, lateText, monthLabel, taka } from "@/components/coaching/payment-parts";
import { INVOICE_STEPS } from "@ayzen/coaching-core";
import { Plus } from "lucide-react";
import { CoachingApiError, useBatches } from "@/lib/coaching-api";
import { useRoster } from "@/lib/okas-api";
import { useCreateInvoice, useInvoices, usePaymentsOverview, type InvoiceItem } from "@/lib/coaching-payments-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Select, StepNav, Steps, Text } from "@/components/coaching/okas/form";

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

function NewInvoice({ periods, onDone }: { periods: string[]; onDone: () => void }) {
  const create = useCreateInvoice();
  const batches = useBatches("active");
  const [tab, setTab] = useState(0);
  const [batchId, setBatchId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [period, setPeriod] = useState(periods[0] ?? "");
  const [amount, setAmount] = useState("");
  const [dueAt, setDueAt] = useState("");
  const roster = useRoster(Number(batchId) || 0);
  const errors: Record<string, string> = {};
  if (!batchId) errors.batchId = "Pick a batch";
  else if (!studentId) errors.studentId = "Pick a student";
  if (!/^\d+$/.test(amount) || Number(amount) <= 0) errors.amount = "Enter the amount in taka";

  function pickBatch(v: string) {
    setBatchId(v); setStudentId("");
    const b = (batches.data ?? []).find((x) => String(x.id) === v);
    if (b && !amount && b.monthlyFee > 0) setAmount(String(b.monthlyFee));
  }
  function finish() {
    if (errors.batchId || errors.studentId) { setTab(0); return; }
    if (errors.amount) return;
    create.mutate({ studentId: Number(studentId), batchId: Number(batchId), period, amount: Number(amount), dueAt: dueAt || undefined }, { onSuccess: onDone });
  }

  return (
    <section className="okas-card">
      <div className="okas-card-head"><div className="okas-card-title">New invoice</div></div>
      <div className="okas-card-body">
        <Steps steps={INVOICE_STEPS} current={tab} onGo={setTab} errors={errors} />
        <div className="okas-form-grid">
          {tab === 0 && <>
            <Field id="ni-batch" label="Batch" error={errors.batchId}>
              <Select id="ni-batch" value={batchId} onChange={pickBatch}>
                <option value="">Select batch</option>
                {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
            <Field id="ni-student" label="Student" error={batchId ? errors.studentId : undefined}>
              <Select id="ni-student" value={studentId} onChange={setStudentId}>
                <option value="">{roster.isLoading && batchId ? "Loading…" : "Select student"}</option>
                {(roster.data?.students ?? []).filter((s) => s.status === "active").map((s) => <option key={s.studentId} value={s.studentId}>{s.fullName}</option>)}
              </Select>
            </Field>
          </>}
          {tab === 1 && <>
            <Field id="ni-period" label="Month">
              <Select id="ni-period" value={period} onChange={setPeriod}>
                {periods.map((p) => <option key={p} value={p}>{monthLabel(p)}</option>)}
              </Select>
            </Field>
            <Field id="ni-amount" label="Amount (৳)" error={tab === 1 ? errors.amount : undefined}><Text id="ni-amount" inputMode="numeric" value={amount} onChange={(v) => setAmount(v.replace(/\D/g, ""))} /></Field>
            <Field id="ni-due" label="Due date" hint="Leave empty to use your usual due day"><Text id="ni-due" type="date" value={dueAt} onChange={setDueAt} /></Field>
          </>}
        </div>
        {create.isError && <p role="alert" className="okas-err">{(create.error as CoachingApiError).message}</p>}
        <StepNav
          current={tab} total={INVOICE_STEPS.length}
          onBack={() => setTab((t) => Math.max(0, t - 1))}
          onNext={() => (errors.batchId || errors.studentId ? undefined : setTab(1))}
          busy={create.isPending} submitLabel="Create invoice" onFinish={finish}
        />
      </div>
    </section>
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
  const [creating, setCreating] = useState(false);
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
      <PageHead eyebrow="Payments" title="Invoices" sub="Every month of fee, per student, with its own status and reminders."
        actions={<button type="button" className="okas-btn" data-variant="primary" onClick={() => setCreating((v) => !v)}><Plus size={14} /> New invoice</button>} />
      {creating && <div style={{ marginBottom: 12 }}><NewInvoice periods={overview.data?.periods ?? []} onDone={() => setCreating(false)} /></div>}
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
              <Empty title="No invoices here" action={<button type="button" className="okas-btn" onClick={() => setCreating(true)}>New invoice</button>}>
                {q || batchId || status !== "all" ? "No invoices match these filters." : "Invoices are created automatically each night. Use New invoice, or Create this month's invoices on Overview."}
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
