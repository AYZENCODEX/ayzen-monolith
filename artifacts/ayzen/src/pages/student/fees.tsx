import { useState } from "react";
import { Check, Copy, Wallet } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import {
  useInvoices, useOverview, useClaimPayment, money, prettyDay, type Invoice, type PaymentMethod, StudentApiError,
} from "@/lib/student-app-api";
import { Empty, BarRow } from "@/components/coaching/okas/ui";

const METHODS: { key: PaymentMethod; label: string; hint: string; needsRef: boolean }[] = [
  { key: "bkash", label: "bKash", hint: "Send money to 01700 000000", needsRef: true },
  { key: "nagad", label: "Nagad", hint: "Send money to 01700 000000", needsRef: true },
  { key: "bank", label: "Bank transfer", hint: "A/C 1234 5678 9012 · Okass Coaching", needsRef: true },
  { key: "cash", label: "Cash at office", hint: "Hand it to the front desk", needsRef: false },
];

function CopyLine({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="student-icon-btn"
      aria-label={`Copy ${value}`}
      style={{ width: 28, height: 28, borderRadius: 9 }}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

export default function StudentFeesPage() {
  const overview = useOverview();
  const invoices = useInvoices();
  const dues = overview.data?.dues;
  const list = invoices.data?.invoices ?? [];
  const [openId, setOpenId] = useState<number | null>(null);

  return (
    <>
      <StudentPageHead eyebrow="Fees" title="Payments" sub={dues && dues.outstanding > 0 ? `${money(dues.outstanding, dues.currency)} outstanding` : "Everything is settled"} />

      {dues && (
        <section className="student-list" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="student-fee-icon">
              <Wallet size={18} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="student-label">Payable now</div>
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>
                {money(dues.outstanding, dues.currency)}
              </div>
            </div>
            <div style={{ textAlign: "right", fontSize: 11.5, color: dues.overdue > 0 ? "var(--ok-danger)" : "var(--ok-muted)" }}>
              {dues.openInvoices} open invoice{dues.openInvoices === 1 ? "" : "s"}
              {dues.overdue > 0 && <div style={{ marginTop: 2 }}>{money(dues.overdue, dues.currency)} overdue</div>}
            </div>
          </div>
        </section>
      )}

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          How to pay
        </div>
        <div className="student-list">
          {METHODS.map((method) => {
            const reference = method.key === "bkash" || method.key === "nagad" ? "01700000000" : method.key === "bank" ? "123456789012" : "";
            return (
              <div key={method.key} className="student-row">
                <span className="student-row-main">
                  <span className="student-row-title">{method.label}</span>
                  <span className="student-row-sub">{method.hint}</span>
                </span>
                {reference && (
                  <span className="student-row-right">
                    <CopyLine value={reference} />
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p style={{ fontSize: 11, color: "var(--ok-muted)", marginTop: 7, lineHeight: 1.5 }}>
          After paying, submit the TrxID below. The office verifies it and your balance updates.
        </p>
      </section>

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          Invoices
        </div>
        {invoices.isLoading ? (
          <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading invoices...</div>
        ) : list.length === 0 ? (
          <Empty title="No invoices">Nothing has been billed to you yet.</Empty>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {list.map((invoice) => (
              <InvoiceCard key={invoice.id} invoice={invoice} open={openId === invoice.id} onToggle={() => setOpenId(openId === invoice.id ? null : invoice.id)} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function InvoiceCard({ invoice, open, onToggle }: { invoice: Invoice; open: boolean; onToggle: () => void }) {
  const payable = Math.max(0, invoice.balance);
  const canClaim = payable > 0 && invoice.status !== "void";
  const [method, setMethod] = useState<PaymentMethod>("bkash");
  const [amount, setAmount] = useState<string>(String(payable));
  const [reference, setReference] = useState("");
  const claim = useClaimPayment(invoice.id);
  const methodDef = METHODS.find((m) => m.key === method)!;

  const submit = () => {
    const value = Number(amount);
    claim.mutate({
      method,
      amount: Number.isFinite(value) ? value : 0,
      reference: reference.trim() || null,
    });
  };

  const error = claim.error as StudentApiError | null;

  return (
    <section className="student-list" style={{ padding: 14 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 650 }}>{invoice.invoiceNumber}</div>
          <div style={{ fontSize: 11.5, color: "var(--ok-muted)", marginTop: 2 }}>
            {invoice.description || "Coaching fee"} · due {prettyDay(invoice.dueAt)}
          </div>
        </div>
        <span className="okas-pill" data-tone={invoice.status === "paid" ? "good" : invoice.overdue ? "danger" : invoice.status === "void" ? "muted" : "warn"}>
          {invoice.overdue && invoice.status !== "paid" ? "overdue" : invoice.status}
        </span>
      </div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 10 }}>
        <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(invoice.balance, invoice.currency)}</span>
        <span style={{ fontSize: 11.5, color: "var(--ok-muted)" }}>of {money(invoice.total, invoice.currency)}</span>
      </div>
      <div style={{ marginTop: 7 }}>
        <BarRow pct={invoice.total > 0 ? Math.round((invoice.amountPaid / invoice.total) * 100) : 0} label={`${invoice.total > 0 ? Math.round((invoice.amountPaid / invoice.total) * 100) : 0}% paid`} />
      </div>

      {invoice.payments.length > 0 && (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
          {invoice.payments.map((payment) => (
            <div key={payment.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--ok-text-2)" }}>
              <span>
                {money(payment.amount, invoice.currency)} · {payment.method ?? "payment"}
              </span>
              <span>{prettyDay(payment.paidAt)}</span>
            </div>
          ))}
        </div>
      )}

      {canClaim && (
        <>
          <button
            type="button"
            onClick={onToggle}
            className="student-btn-light"
            style={{ marginTop: 12, width: "100%", background: "var(--ok-accent)", color: "#fff" }}
          >
            {open ? "Close" : "I have paid"}
          </button>

          {open && (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 9 }}>
              <div className="student-grid-2">
                {METHODS.map((m) => (
                  <button key={m.key} type="button" className="student-pick" data-on={method === m.key ? "1" : "0"} onClick={() => setMethod(m.key)}>
                    <b>{m.label}</b>
                    <span>{m.needsRef ? "TrxID needed" : "No reference"}</span>
                  </button>
                ))}
              </div>
              <label className="okas-field">
                <span className="okas-label">Amount</span>
                <input className="okas-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </label>
              {methodDef.needsRef && (
                <label className="okas-field">
                  <span className="okas-label">{method === "bank" ? "Transfer reference" : "TrxID"}</span>
                  <input
                    className="okas-input"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder={method === "bank" ? "e.g. FT26123ABCD" : "e.g. 9F7A2K1LQ0"}
                    maxLength={64}
                  />
                </label>
              )}
              {error && (
                <div className="okas-err" role="alert">
                  {error.message}
                </div>
              )}
              {claim.isSuccess && (
                <div className="okas-note" role="status">
                  Submitted. The office will verify it and update your balance.
                </div>
              )}
              <button
                type="button"
                className="student-btn-light"
                style={{ background: "var(--ok-accent)", color: "#fff", width: "100%" }}
                disabled={claim.isPending}
                onClick={submit}
              >
                {claim.isPending ? "Submitting..." : `Submit ${money(Number(amount) || 0, invoice.currency)}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
