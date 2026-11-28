/** pages/sylo/plans.tsx — /vault/credit/plans : Pro and Ultra subscriptions, priced in AZN. */
import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QK, errorMessage, fmtAzn, fmtAznUsd, syloSub, type PlanDef } from "@/lib/sylo-credit-api";
import { Head, Kpis } from "./credit-ui";

const MONTHS = [1, 6, 12];
const label = (m: number) => (m === 1 ? "1 month" : `${m} months`);

export default function SyloPlans() {
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: QK.plans, queryFn: syloSub.plans });
  const mine = useQuery({ queryKey: QK.sub, queryFn: syloSub.mine });
  const [months, setMonths] = useState(1);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; short?: boolean } | null>(null);

  const buy = useMutation({
    mutationFn: (plan: string) => syloSub.buy({ plan, months }),
    onSuccess: async (r) => {
      setConfirm(null);
      setMsg({ ok: true, text: `${r.plan === "ultra" ? "Ultra" : "Pro"} is active until ${new Date(r.expiresAt).toISOString().slice(0, 10)}. ${fmtAznUsd(r.aznSpent)} spent.` });
      await Promise.all([qc.invalidateQueries({ queryKey: QK.sub }), qc.invalidateQueries({ queryKey: QK.summary })]);
    },
    onError: (e) => { setConfirm(null); setMsg({ ok: false, short: /Add AZN/.test(errorMessage(e, "")), text: errorMessage(e, "Couldn’t buy this plan. Nothing was charged.") }); },
  });

  const m = mine.data;
  const active = m && m.plan !== "free";
  return (
    <div className="stack t-moss">
      <Head eyebrow="Credit · Subscription" title="Plans" sub="Pay with your AZN balance. 1 AZN = $0.01." />
      <Kpis items={[
        ["Current plan", m ? (active ? m.plan.toUpperCase() : "Free") : "…", active && m?.expiresAt ? `until ${new Date(m.expiresAt).toISOString().slice(0, 10)}` : undefined],
        ["AZN balance", m ? fmtAznUsd(m.aznBalance) : "…", <Link href="/vault/credit" key="b" className="mono">Add AZN ›</Link>],
      ]} />

      <div className="seg" role="tablist" aria-label="Billing period">
        {MONTHS.map((x) => <button key={x} type="button" role="tab" aria-selected={months === x} className={months === x ? "on" : ""} onClick={() => { setMonths(x); setConfirm(null); }}>{label(x)}</button>)}
      </div>

      {msg && (
        <div className="note" role="alert"><b>{msg.text}</b>{msg.short && <> <Link href="/vault/credit" className="btn sm p" style={{ marginLeft: 8 }}>Add AZN</Link></>}</div>
      )}

      {plans.isPending && <div className="card"><div className="body" role="status">Loading…</div></div>}
      {plans.error && <div className="note" role="alert"><b>Couldn’t load plans.</b> <button className="btn sm" type="button" onClick={() => void plans.refetch()}>Retry</button></div>}

      <div className="plans">
        {(plans.data?.plans ?? []).map((p: PlanDef) => {
          const t = p.tiers.find((x) => x.months === months)!;
          const current = active && m?.plan === p.id;
          return (
            <section className={`card plan ${p.id === "ultra" ? "hot" : ""}`} key={p.id}>
              <header><h3>{p.label}</h3><span>{current ? "current" : p.id === "ultra" ? "best value" : ""}</span></header>
              <div className="body">
                <div className="price"><b className="num">{fmtAzn(t.azn)}</b><span className="mono">AZN</span></div>
                <div className="hint"><b style={{ color: "var(--tx)" }}>${t.usd}</b> · {fmtAzn(t.perMonthAzn)} AZN / month</div>
                {t.wasAzn ? (
                  <div className="save"><s className="num">{fmtAzn(t.wasAzn)} AZN</s> <span className="pill ok">Save {fmtAzn(t.saveAzn)} AZN (${t.wasUsd! - t.usd})</span></div>
                ) : <div className="save">&nbsp;</div>}
                <button type="button" className="btn p" style={{ width: "100%", marginTop: 14 }} disabled={buy.isPending}
                  onClick={() => (confirm === p.id ? buy.mutate(p.id) : (setMsg(null), setConfirm(p.id)))}>
                  {buy.isPending && confirm === p.id ? "Processing…" : confirm === p.id ? `Confirm · pay ${fmtAznUsd(t.azn)}` : current ? `Extend ${label(months)}` : `Get ${p.label} · ${label(months)}`}
                </button>
                {confirm === p.id && <button type="button" className="btn g" style={{ width: "100%", marginTop: 8 }} onClick={() => setConfirm(null)}>Cancel</button>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
