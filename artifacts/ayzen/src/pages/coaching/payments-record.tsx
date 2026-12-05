import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { firstStepWithError, PAYMENT_STEPS } from "@ayzen/coaching-core";
import { useBatches } from "@/lib/coaching-api";
import { useDueList, useInvoiceAction, type InvoiceItem } from "@/lib/coaching-payments-api";
import { Field, FormNote, Segmented, StepNav, Steps, Text } from "@/components/coaching/okas/form";
import { Card, Empty, Loading, PageHead } from "@/components/coaching/okas/ui";

/**
 * Take a payment in three steps: which batch, which student's invoice, then how the money came in.
 * Cash marks the invoice paid; "guardian paid online" files a claim for verification, which keeps
 * the owner's rule that a payment is only real once it is confirmed. Nothing here writes a fee
 * amount the owner did not set - the invoice already carries it.
 */

const taka = (n: number) => `৳${n.toLocaleString("en-BD")}`;
const paidOn = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";

function BatchStep({ batchId, onPick }: { batchId: number | null; onPick: (id: number) => void }) {
  const batches = useBatches("active");
  const list = batches.data ?? [];
  if (batches.isLoading) return <Loading rows={3} />;
  if (!list.length) return <Empty title="No active batches">Create a batch before taking payments.</Empty>;
  return (
    <div className="okas-pick-grid">
      {list.map((b) => (
        <button
          key={b.id}
          type="button"
          className="okas-pick"
          data-active={b.id === batchId ? "true" : undefined}
          onClick={() => onPick(b.id)}
        >
          <span className="okas-strong">{b.name}</span>
          <span className="okas-hint">{b.enrolled}/{b.capacity} students · {taka(b.monthlyFee)}/month</span>
        </button>
      ))}
    </div>
  );
}

function InvoiceStep({
  batchId, q, setQ, picked, onPick,
}: { batchId: number | null; q: string; setQ: (v: string) => void; picked: InvoiceItem | null; onPick: (i: InvoiceItem) => void }) {
  const due = useDueList({ batchId, q, scope: "all" });
  const rows = useMemo(() => due.data?.invoices ?? [], [due.data]);

  return (
    <div className="okas-stack">
      <div className="okas-toolbar">
        <div className="okas-search" style={{ flex: 1, minWidth: 180 }}>
          <Text id="pay-q" value={q} onChange={setQ} placeholder="Search student or invoice number" ariaLabel="Search students" />
        </div>
      </div>
      {due.isLoading ? (
        <Loading rows={3} />
      ) : rows.length === 0 ? (
        <Empty title="Nothing outstanding">Every invoice in this batch is settled. Pick another batch.</Empty>
      ) : (
        <ul className="okas-list okas-picklist">
          {rows.map((inv) => (
            <li key={inv.id}>
              <button
                type="button"
                className="okas-list-row okas-pick-row"
                data-active={picked?.id === inv.id ? "true" : undefined}
                onClick={() => onPick(inv)}
              >
                <span className="okas-list-main">
                  <span className="okas-strong">
                    {inv.fullName}{inv.nickname ? <span className="okas-hint"> ({inv.nickname})</span> : null}
                  </span>
                  <span className="okas-hint">
                    {inv.number} · {inv.batchName} · due {paidOn(inv.dueAt)}
                    {inv.daysLate > 0 ? ` · ${inv.daysLate}d late` : ""}
                  </span>
                </span>
                <span className="okas-list-actions">
                  <span className="okas-num okas-strong">{taka(inv.amount)}</span>
                  <span className="okas-pill" data-tone={inv.display === "overdue" ? "danger" : "info"}>
                    {inv.display === "overdue" ? "Overdue" : inv.display === "claimed" ? "Awaiting verify" : "Due"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PaymentsRecord() {
  const [, navigate] = useLocation();
  const [step, setStep] = useState(0);
  const [batchId, setBatchId] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<InvoiceItem | null>(null);
  const [method, setMethod] = useState<"mark-paid" | "claim" | "void">("mark-paid");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<{ name: string; action: string } | null>(null);
  const action = useInvoiceAction();

  function validateForStep1() {
    const e: Record<string, string> = {};
    if (!picked) e.invoiceId = "Pick the invoice you are settling";
    return e;
  }

  async function submit() {
    const e = validateForStep1();
    if (Object.keys(e).length) { setErrors(e); setStep(firstStepWithError(PAYMENT_STEPS, e)); return; }
    if (!picked) return;
    setErrors({});
    try {
      await action.mutateAsync({ id: picked.id, action: method, note: note.trim() });
      setDone({
        name: picked.fullName,
        action: method === "mark-paid" ? "marked paid" : method === "claim" ? "sent for verification" : "voided",
      });
      setPicked(null); setNote(""); setStep(0);
    } catch {
      /* the banner below reads action.error */
    }
  }

  return (
    <div className="okas-stack">
      <PageHead
        eyebrow="Money"
        title="Take a payment"
        sub="Batch, student, then how the money came in. Cash settles the invoice straight away."
        actions={<Link href="/coaching/payments/due" className="okas-btn" data-variant="ghost">Due list</Link>}
      />

      {done && (
        <FormNote tone="good">
          {done.name} {done.action}.{" "}
          <Link href="/coaching/payments/due" className="okas-link">Back to dues</Link>
        </FormNote>
      )}
      {action.isError && <FormNote tone="danger">{(action.error as Error).message}</FormNote>}

      <Card>
        <Steps steps={PAYMENT_STEPS} current={step} onGo={setStep} errors={errors} />

        {step === 0 && (
          <div className="okas-step-pane">
            <BatchStep batchId={batchId} onPick={(id) => { setBatchId(id); setPicked(null); setStep(1); }} />
          </div>
        )}

        {step === 1 && (
          <div className="okas-step-pane">
            <InvoiceStep batchId={batchId} q={q} setQ={setQ} picked={picked} onPick={setPicked} />
            {errors.invoiceId && <FormNote tone="danger">{errors.invoiceId}</FormNote>}
          </div>
        )}

        {step === 2 && picked && (
          <div className="okas-step-pane">
            <div className="okas-summary">
              <div>
                <div className="okas-hint">Student</div>
                <div className="okas-strong">{picked.fullName}</div>
                <div className="okas-hint">{picked.number} · {picked.batchName}</div>
              </div>
              <div>
                <div className="okas-hint">Amount on the invoice</div>
                <div className="okas-stat-value">{taka(picked.amount)}</div>
              </div>
              <div>
                <div className="okas-hint">Was due</div>
                <div className="okas-strong">{paidOn(picked.dueAt)}</div>
              </div>
            </div>

            <div style={{ marginTop: 16 }}>
              <Segmented
                name="How it was paid"
                value={method}
                onChange={(v) => setMethod(v as typeof method)}
                options={[
                  { key: "mark-paid", label: "Cash in hand" },
                  { key: "claim", label: "Guardian paid online" },
                  { key: "void", label: "Void this invoice" },
                ]}
              />
            </div>

            <div className="okas-form-grid" style={{ marginTop: 14 }}>
              <Field
                id="pay-note"
                label="Note"
                hint={method === "mark-paid" ? "Optional. e.g. handed to the front desk." : method === "claim" ? "How they paid: bKash, bank, cash to a teacher." : "Why it is being voided."}
              >
                <Text id="pay-note" value={note} onChange={setNote} placeholder={method === "mark-paid" ? "Received by..." : "bKash trxid..."} />
              </Field>
            </div>

            <p className="okas-hint" style={{ marginTop: 10 }}>
              {method === "mark-paid"
                ? "This settles the invoice now. Use it only when the money is actually with you."
                : method === "claim"
                ? "Files a claim; the invoice stays open until someone verifies it."
                : "Voiding keeps the record but removes the amount from what is owed."}
            </p>
          </div>
        )}

        <StepNav
          current={step}
          total={PAYMENT_STEPS.length}
          busy={action.isPending}
          onBack={() => (step === 0 ? navigate("/coaching/payments") : setStep(step - 1))}
          onNext={() => {
            if (step === 1) { const e = validateForStep1(); if (Object.keys(e).length) { setErrors(e); return; } }
            setErrors({});
            setStep(Math.min(step + 1, PAYMENT_STEPS.length - 1));
          }}
          onFinish={submit}
          submitLabel={method === "mark-paid" ? "Mark paid" : method === "claim" ? "Send for verification" : "Void invoice"}
          nextLabel={step === 0 ? "Choose student" : "Review"}
        />
        {step === 0 && batchId == null && <p className="okas-hint" style={{ marginTop: 8 }}>Pick a batch to continue.</p>}
      </Card>
    </div>
  );
}
