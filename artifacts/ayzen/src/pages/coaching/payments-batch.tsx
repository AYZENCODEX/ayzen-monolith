import { useState } from "react";
import { Link } from "wouter";
import { PAYMENT_LIMITS } from "@ayzen/coaching-core";
import { ProgressBar } from "@/components/coaching/syllabus-parts";
import { SummaryStrip, monthLabel, taka } from "@/components/coaching/payment-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import { useGenerateInvoices, usePaymentsOverview, useSaveDueDay, type BatchCollection, type PaymentsOverview } from "@/lib/coaching-payments-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Select, Text } from "@/components/coaching/okas/form";

function BatchRow({ b }: { b: BatchCollection }) {
  return (
    <Card
      title={<span>{b.name}{b.status === "archived" && <span style={{ marginLeft: 8 }}><Pill tone="muted">Archived</Pill></span>}</span>}
      sub={`${b.enrolled} students · ${b.monthlyFee > 0 ? `${taka(b.monthlyFee)}/mo` : "No monthly fee"}`}
      right={b.count > 0 ? <Pill tone={b.collectionPct >= 80 ? "good" : b.collectionPct >= 40 ? "warn" : "danger"}>{b.collectionPct}% collected</Pill> : null}
    >
      <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {b.count === 0 ? (
          <p className="okas-hint">{b.monthlyFee === 0 ? "Set a monthly fee on the batch to bill its students." : "No invoices for this month yet."}</p>
        ) : (
          <>
            <ProgressBar pct={b.collectionPct} label={`${b.name} collection`} />
            <div>
              <div className="okas-rowline"><span className="okas-rowline-k">Billed</span><span className="okas-rowline-v">{taka(b.billed)} <span className="okas-hint">({b.count})</span></span></div>
              <div className="okas-rowline"><span className="okas-rowline-k">Collected</span><span className="okas-rowline-v">{taka(b.paid)} <span className="okas-hint">({b.paidCount})</span></span></div>
              <div className="okas-rowline"><span className="okas-rowline-k">Still to collect</span><span className="okas-rowline-v">{taka(b.outstanding)} <span className="okas-hint">({b.outstandingCount})</span></span></div>
              {b.claimedCount > 0 && <div className="okas-rowline"><span className="okas-rowline-k">Awaiting verify</span><span className="okas-rowline-v">{taka(b.claimed)} <span className="okas-hint">({b.claimedCount})</span></span></div>}
              {b.overdueCount > 0 && <div className="okas-rowline"><span className="okas-rowline-k" style={{ color: "#ff9d9d" }}>Overdue</span><span className="okas-rowline-v" style={{ color: "#ff9d9d" }}>{taka(b.overdue)} <span className="okas-hint">({b.overdueCount})</span></span></div>}
            </div>
          </>
        )}
        <Link href={`/coaching/payments/invoices?batchId=${b.id}`} className="okas-btn" data-size="sm" style={{ alignSelf: "flex-start" }}>Invoices</Link>
      </div>
    </Card>
  );
}

function DueDayForm({ current }: { current: number }) {
  const [value, setValue] = useState(String(current));
  const save = useSaveDueDay();
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= PAYMENT_LIMITS.dueDayMin && n <= PAYMENT_LIMITS.dueDayMax;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 10 }}>
        <div style={{ width: 90 }}>
          <Field id="due-day" label="Due on day">
            <Text id="due-day" inputMode="numeric" value={value} onChange={(v) => { save.reset(); setValue(v.replace(/\D/g, "").slice(0, 2)); }} />
          </Field>
        </div>
        <button className="okas-btn" data-variant="primary" disabled={!valid || n === current || save.isPending} onClick={() => save.mutate(n)}>
          {save.isPending ? "Saving..." : "Save"}
        </button>
        {save.isSuccess && <span role="status" className="okas-hint" style={{ color: "#7ee0a8" }}>Saved</span>}
      </div>
      <p className="okas-hint">Applies to invoices created from now on. A student who joins after the 1st gets at least {PAYMENT_LIMITS.newJoinGraceDays} days to pay their first invoice.</p>
      {!valid && value !== "" && <p role="alert" className="okas-err">Pick a day from {PAYMENT_LIMITS.dueDayMin} to {PAYMENT_LIMITS.dueDayMax}.</p>}
      {save.isError && <p role="alert" className="okas-err">{(save.error as CoachingApiError).message}</p>}
    </div>
  );
}

function Body({ d }: { d: PaymentsOverview }) {
  const generate = useGenerateInvoices();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {d.pendingClaims > 0 && (
        <div className="okas-note" data-tone="warn" role="status">
          {d.pendingClaims} payment {d.pendingClaims === 1 ? "claim is" : "claims are"} waiting.{" "}
          <Link href="/coaching/payments/verify" style={{ fontWeight: 600, textDecoration: "underline" }}>Review now</Link>
        </div>
      )}
      <SummaryStrip s={d.totals} />

      {(d.canGenerate || d.period < d.currentPeriod) && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <button className="okas-btn" disabled={generate.isPending} onClick={() => generate.mutate(d.period)}>
            {generate.isPending ? "Creating..." : `Create ${monthLabel(d.period)} invoices`}
          </button>
          <p className="okas-hint" style={{ margin: 0 }}>Also created automatically every night, so this is only for a student you just enrolled.</p>
        </div>
      )}
      {generate.isSuccess && (
        <div role="status" className="okas-note" data-tone={generate.data.created > 0 ? "good" : "warn"}>
          {generate.data.created > 0
            ? `Created ${generate.data.created} new ${generate.data.created === 1 ? "invoice" : "invoices"}.`
            : generate.data.billable > 0 && generate.data.invoiced >= generate.data.billable
              ? "Every billable student already has an invoice for this month."
              : "No new invoices were created."}
          {generate.data.noFee > 0 && ` ${generate.data.noFee} active ${generate.data.noFee === 1 ? "student has" : "students have"} no fee (batch fee is 0), so they are not billed. Set a monthly fee on the batch, or use New invoice on the Invoices tab.`}
        </div>
      )}
      {generate.isError && <p role="alert" className="okas-err">{(generate.error as CoachingApiError).message}</p>}

      {d.batches.length === 0 ? (
        <Empty title="No batches yet" action={<Link href="/coaching/batches/new" className="okas-btn">Create a batch</Link>}>
          Create a batch to start billing.
        </Empty>
      ) : (
        <div className="okas-grid" data-cols="2">{d.batches.map((b) => <BatchRow key={b.id} b={b} />)}</div>
      )}

      <Card title="Invoice due day" sub="When the month's fee falls due">
        <div className="okas-card-body" style={{ paddingTop: 0 }}>
          <DueDayForm key={d.dueDay} current={d.dueDay} />
        </div>
      </Card>
    </div>
  );
}

export default function PaymentsBatch() {
  const [period, setPeriod] = useState<string | null>(null);
  const { data, isLoading, isError, refetch, isPlaceholderData } = usePaymentsOverview(period);
  return (
    <>
      <PageHead
        eyebrow="Payments"
        title="Collections"
        sub="This month's billing per batch, and what is still to collect."
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <Link href="/coaching/payments/due" className="okas-btn" data-size="sm">Due list</Link>
            <Link href="/coaching/payments/invoices" className="okas-btn" data-size="sm">All invoices</Link>
          </div>
        }
      />
      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load payments.</ErrorNote>}
      {data && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field id="pb-period" label="Month">
            <Select id="pb-period" value={data.period} onChange={(v) => setPeriod(v)}>
              {data.periods.map((p) => <option key={p} value={p}>{monthLabel(p)}</option>)}
            </Select>
          </Field>
          <div style={{ opacity: isPlaceholderData ? 0.6 : 1 }}><Body d={data} /></div>
        </div>
      )}
    </>
  );
}
