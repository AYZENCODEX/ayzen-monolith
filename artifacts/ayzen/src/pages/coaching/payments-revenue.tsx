import { useState } from "react";
import { monthLabel, taka } from "@/components/coaching/payment-parts";
import { useRevenue } from "@/lib/coaching-payments-api";
import { Card, Empty, ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export default function PaymentsRevenue() {
  const [months, setMonths] = useState(6);
  const { data, isLoading, isError, refetch } = useRevenue(months);
  const collected = data?.monthly.reduce((n, m) => n + m.collected, 0) ?? 0;
  const billed = data?.monthly.reduce((n, m) => n + m.billed, 0) ?? 0;
  const top = Math.max(1, ...(data?.monthly ?? []).map((m) => m.billed));

  return (
    <>
      <PageHead eyebrow="Payments" title="Revenue" sub="What was billed, what came in, and how it was paid." />
      <div className="okas-toolbar">
        {[3, 6, 12].map((n) => (
          <button key={n} type="button" className="okas-btn" data-size="sm" data-variant={months === n ? "primary" : undefined} onClick={() => setMonths(n)}>{n} months</button>
        ))}
      </div>
      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load revenue.</ErrorNote>}
      {data && (data.monthly.length === 0 ? (
        <Empty title="No invoices in this window">Create invoices to see revenue here.</Empty>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="okas-kpis">
            <div className="okas-kpi" data-tone="good"><div className="okas-kpi-k">Collected</div><div className="okas-kpi-v">{taka(collected)}</div><div className="okas-kpi-h">{pct(collected, billed)}% of billed</div></div>
            <div className="okas-kpi"><div className="okas-kpi-k">Billed</div><div className="okas-kpi-v">{taka(billed)}</div><div className="okas-kpi-h">last {months} months</div></div>
            <div className="okas-kpi" data-tone={billed - collected > 0 ? "warn" : "good"}><div className="okas-kpi-k">Not collected</div><div className="okas-kpi-v">{taka(billed - collected)}</div><div className="okas-kpi-h">pending, overdue, claimed</div></div>
          </div>
          <Card title="By month" sub="Bar = billed, filled part = collected">
            <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              {data.monthly.map((m) => (
                <div key={m.period}>
                  <div className="okas-rowline"><span className="okas-rowline-k">{monthLabel(m.period)}</span><span className="okas-rowline-v">{taka(m.collected)} <span className="okas-hint">of {taka(m.billed)}</span></span></div>
                  <div style={{ height: 8, borderRadius: 999, background: "var(--ok-line)", width: `${Math.max(6, (m.billed / top) * 100)}%`, overflow: "hidden" }} role="img" aria-label={`${pct(m.collected, m.billed)}% collected`}>
                    <div style={{ height: "100%", width: `${pct(m.collected, m.billed)}%`, background: "var(--okas-accent, #1b6b4a)" }} />
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="okas-grid" data-cols="2">
            <Card title="By method" sub="Verified payments">
              <div className="okas-card-body" style={{ paddingTop: 0 }}>
                {data.methods.length === 0 ? <p className="okas-hint">No verified payments yet.</p> : data.methods.map((m) => (
                  <div className="okas-rowline" key={m.method}><span className="okas-rowline-k" style={{ textTransform: "capitalize" }}>{m.method}</span><span className="okas-rowline-v">{taka(m.amount)} <span className="okas-hint">({m.n})</span></span></div>
                ))}
              </div>
            </Card>
            <Card title="By batch" sub="Collected vs billed">
              <div className="okas-card-body" style={{ paddingTop: 0 }}>
                {data.batches.map((b) => (
                  <div className="okas-rowline" key={b.id}><span className="okas-rowline-k">{b.name}</span><span className="okas-rowline-v">{taka(b.collected)} <span className="okas-hint">/ {taka(b.billed)}</span></span></div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ))}
    </>
  );
}
