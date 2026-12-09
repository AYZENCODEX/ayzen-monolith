import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Banknote, CalendarClock, Check, CreditCard, ShieldCheck } from "lucide-react";
import { usePaymentsOverview, useSaveDueDay } from "@/lib/coaching-payments-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat } from "@/components/coaching/okas/ui";

const taka = (n: number) => `৳${n.toLocaleString("en-US")}`;

/**
 * Finance → Payment Method.
 *
 * Two real things live here: the invoice due day (a persisted workspace setting) and the
 * batches' monthly fee, which is what a guardian actually pays. Online checkout is not
 * connected, so the collection card says so instead of showing card fields that go nowhere.
 */
export default function PaymentMethodPage() {
  const { data, isLoading, isError, error, refetch } = usePaymentsOverview(null);
  const save = useSaveDueDay();
  const [dueDay, setDueDay] = useState("10");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.dueDay != null) setDueDay(String(data.dueDay));
  }, [data?.dueDay]);

  const batches = data?.batches ?? [];
  const dirty = !!data && Number(dueDay) !== data.dueDay;

  async function submit() {
    const n = Number(dueDay);
    if (!Number.isFinite(n) || n < 1 || n > 28) return;
    await save.mutateAsync(n);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  return (
    <>
      <PageHead
        eyebrow="Finance"
        title="Payment Method"
        sub="How fees are priced, when invoices fall due, and the offline collection path this workspace uses."
        actions={
          <Link href="/coaching/payments/record" className="okas-btn" data-variant="primary">
            <Banknote /> Take payment
          </Link>
        }
      />

      {isLoading ? (
        <Card><Loading rows={4} /></Card>
      ) : isError || !data ? (
        <ErrorNote error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <div className="okas-stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
            <Stat label="Billed" value={taka(data.totals.billed)} hint={`${data.totals.count} invoices · ${data.period}`} />
            <Stat label="Collected" value={taka(data.totals.paid)} hint={`${data.totals.collectionPct}% collection`} tone="accent" />
            <Stat label="Outstanding" value={taka(data.totals.outstanding)} hint={`${data.totals.outstandingCount} open`} tone={data.totals.outstanding ? "warn" : undefined} />
            <Stat label="Pending claims" value={data.pendingClaims} hint="Waiting for your review" tone={data.pendingClaims ? "warn" : undefined} />
          </div>

          <div className="okas-split-2">
            <Card title="Invoice schedule" sub="The day of the month this workspace bills guardians" right={<Pill tone="good" dot>Saved setting</Pill>}>
              <div className="okas-field">
                <span className="okas-label">Due day</span>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <select
                    className="okas-select"
                    style={{ width: 150 }}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    aria-label="Invoice due day"
                  >
                    {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="okas-btn"
                    data-variant="primary"
                    disabled={!dirty || save.isPending}
                    onClick={() => void submit()}
                  >
                    {save.isPending ? "Saving…" : saved ? <><Check /> Saved</> : "Save"}
                  </button>
                </div>
                <p className="okas-hint">
                  Invoices for the period are dated on this day. Changing it affects invoices generated after the
                  change; existing invoices keep their date.
                </p>
              </div>
              {save.isError ? <ErrorNote error={save.error} /> : null}
              <div className="okas-notice" style={{ marginTop: 14 }}>
                <CalendarClock />
                <span>
                  <b>Generation is manual.</b> Nothing is charged automatically. You generate the period from
                  Payments, review it, then guardians pay and you mark it paid.
                </span>
              </div>
            </Card>

            <Card title="Collection path" sub="How money actually reaches you">
              <div className="okas-kv">
                <div className="okas-kv-row"><span className="okas-kv-k">bKash / Nagad</span><span className="okas-kv-v">Guardian sends, you approve the claim</span></div>
                <div className="okas-kv-row"><span className="okas-kv-k">Cash</span><span className="okas-kv-v">Collect at centre, mark paid</span></div>
                <div className="okas-kv-row"><span className="okas-kv-k">Card checkout</span><span className="okas-kv-v"><Pill tone="muted">Not connected</Pill></span></div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                <Link href="/coaching/payments/verify" className="okas-btn" data-size="sm">Review claims</Link>
                <Link href="/coaching/payments/history" className="okas-btn" data-size="sm" data-variant="ghost">Payment history</Link>
              </div>
              <div className="okas-notice" style={{ marginTop: 12 }}>
                <CreditCard />
                <span>
                  <b>No gateway credentials are stored.</b> This workspace has no card processor configured, so the
                  console never asks for or keeps payment instrument details.
                </span>
              </div>
            </Card>
          </div>

          <Card
            title="Batch fees"
            sub="What each batch pays per month — the amount invoices are generated from"
            flush
            right={<Link href="/coaching/batches" className="okas-link">Edit batches</Link>}
          >
            {batches.length === 0 ? (
              <div style={{ padding: 18 }}>
                <Empty title="No batches yet" action={<Link href="/coaching/batches/new" className="okas-btn" data-size="sm">Create batch</Link>}>
                  A batch needs a monthly fee before invoices can be generated.
                </Empty>
              </div>
            ) : (
              <div className="okas-table-wrap" style={{ border: 0, borderRadius: 0 }}>
                <table className="okas-table">
                  <thead>
                    <tr>
                      <th>Batch</th>
                      <th>Students</th>
                      <th>Monthly fee</th>
                      <th style={{ textAlign: "right" }}>Collected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <b>{b.name}</b>
                          {b.status === "archived" ? <span style={{ marginLeft: 8 }}><Pill tone="muted">Archived</Pill></span> : null}
                        </td>
                        <td>{b.enrolled}</td>
                        <td>{taka(b.monthlyFee)}</td>
                        <td style={{ textAlign: "right" }}>{taka(b.paid)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="okas-notice">
            <ShieldCheck />
            <span>
              <b>Fee changes are audited.</b> Every invoice you mark paid, void or approve lands in the activity
              trail under Settings → Security.
            </span>
          </div>
        </>
      )}
    </>
  );
}
