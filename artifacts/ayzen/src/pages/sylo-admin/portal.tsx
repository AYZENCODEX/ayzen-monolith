/** pages/sylo-admin/portal.tsx — pages of the Sylo admin portal (/admin/vault/portal/*). Admin only. */
import { useState } from "react";
import { Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { errorMessage, fmtAznUsd, fmtDate, fmtUsd, payKindLabel, type Order } from "@/lib/sylo-credit-api";
import { Card, Head, Kpis } from "@/pages/sylo/credit-ui";

const B = "/admin/vault/portal";
const day = (s: string | null | undefined) => (s ? new Date(s).toISOString().slice(0, 10) : "—");
const Err = ({ q }: { q: { error: unknown; refetch: () => unknown } }) =>
  q.error ? <div className="note" role="alert"><b>Couldn’t load.</b> <button type="button" className="btn sm" onClick={() => void q.refetch()}>Retry</button></div> : null;

/* ── Overview ───────────────────────────────────────────────────────── */
export function PortalOverview() {
  const q = useQuery({ queryKey: ["sx-admin", "stats"], queryFn: () => customFetch<{ pendingOrders: number; sales30d: { azn: number; usd: number; orders: number }; activeSubscribers: number; users: number; aznInCirculation: number }>("/api/admin/sylo/stats") });
  const d = q.data;
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Overview" sub="What needs you today." />
      <Err q={q} />
      <Kpis items={[
        ["Pending orders", d ? d.pendingOrders : "…", <Link key="o" href={`${B}/orders`} className="mono">Review ›</Link>],
        ["Sales · 30 days", d ? fmtUsd(d.sales30d.usd) : "…", d ? `${d.sales30d.azn.toLocaleString()} AZN · ${d.sales30d.orders} orders` : undefined],
        ["Active subscribers", d ? d.activeSubscribers : "…", "Pro + Ultra"],
        ["Users", d ? d.users : "…", d ? `${fmtAznUsd(d.aznInCirculation)} held` : undefined],
      ]} />
      <Card title="Shortcuts" flush>
        {[["Orders", "Approve or reject payments", "orders"], ["Users & AZN", "Find a user, adjust balance", "users"], ["Pricing & payment", "AZN price, where users pay", "pricing"], ["Action fees", "Per-record view fees", "fees"]].map(([t, s, h]) => (
          <Link key={h} href={`${B}/${h}`} className="row go" style={{ padding: "14px 18px" }}><div className="g"><b>{t}</b><span>{s}</span></div></Link>
        ))}
      </Card>
    </div>
  );
}

/* ── Orders ─────────────────────────────────────────────────────────── */
type AdminOrder = Order & { username?: string | null };
export function PortalOrders() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["sx-admin", "orders", status], queryFn: () => customFetch<{ orders: AdminOrder[] }>(`/api/admin/sylo/credit/orders?status=${status}`) });
  const act = useMutation({
    mutationFn: ({ id, kind }: { id: number; kind: "approve" | "reject" }) => customFetch(`/api/admin/sylo/credit/orders/${id}/${kind}`, { method: "POST", body: JSON.stringify({ note: notes[id] ?? "" }) }),
    onSuccess: () => { setErr(null); void qc.invalidateQueries({ queryKey: ["sx-admin"] }); },
    onError: (e) => setErr(errorMessage(e, "Couldn’t update the order.")),
  });
  const list = q.data?.orders ?? [];
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Orders" sub="Check the payment arrived, then approve. AZN is added on approval." />
      <div className="seg" role="tablist">{(["pending", "approved", "rejected"] as const).map((s) => <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>{s}</button>)}</div>
      {err && <div className="note" role="alert"><b>{err}</b></div>}
      <Err q={q} />
      {q.isPending && <div className="card"><div className="body" role="status">Loading…</div></div>}
      {!q.isPending && list.length === 0 && <div className="card"><div className="body" style={{ color: "var(--mu)" }}>No {status} orders.</div></div>}
      {list.map((o) => (
        <section className="card mb" key={o.id}>
          <header><h3>{o.orderNo}</h3><span>{fmtDate(o.createdAt)}</span></header>
          <div className="body">
            <div className="row" style={{ padding: "4px 0" }}><span className="dl" style={{ width: 110, color: "var(--di)" }}>User</span><b>{o.username ?? `#${o.id}`}</b></div>
            <div className="row" style={{ padding: "4px 0" }}><span className="dl" style={{ width: 110, color: "var(--di)" }}>Amount</span><b>{fmtAznUsd(o.aznAmount)}</b></div>
            <div className="row" style={{ padding: "4px 0" }}><span className="dl" style={{ width: 110, color: "var(--di)" }}>Paid with</span><span>{payKindLabel(o.payKind)} · {o.payAccount}</span></div>
            <div className="row" style={{ padding: "4px 0" }}><span className="dl" style={{ width: 110, color: "var(--di)" }}>Txn / hash</span><span className="mono" style={{ overflowWrap: "anywhere" }}>{o.referenceId}</span></div>
            {o.adminNote && <div className="hint">Note: {o.adminNote}</div>}
            {status === "pending" && (
              <>
                <div className="fld" style={{ marginTop: 10 }}><div className="in" style={{ color: "var(--tx)" }}><input placeholder="Note (optional)" value={notes[o.id] ?? ""} onChange={(e) => setNotes((p) => ({ ...p, [o.id]: e.target.value }))} /></div></div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn p" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, kind: "approve" })}>Approve</button>
                  <button type="button" className="btn" disabled={act.isPending} onClick={() => act.mutate({ id: o.id, kind: "reject" })}>Reject</button>
                </div>
              </>
            )}
            {status !== "pending" && <span className={`pill ${status === "approved" ? "ok" : "warn"}`}>{status}</span>}
          </div>
        </section>
      ))}
    </div>
  );
}

/* ── Subscriptions ──────────────────────────────────────────────────── */
export function PortalSubs() {
  const q = useQuery({ queryKey: ["sx-admin", "subs"], queryFn: () => customFetch<{ subscriptions: { userId: number; plan: string; status: string; expiresAt: string | null; username: string | null; email: string | null }[] }>("/api/admin/sylo/subscriptions") });
  const list = q.data?.subscriptions ?? [];
  const live = (x: { expiresAt: string | null; status: string }) => x.status === "active" && !!x.expiresAt && new Date(x.expiresAt).getTime() > Date.now();
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Subscriptions" sub="Everyone on Pro or Ultra." />
      <Err q={q} />
      <Card title="Subscribers" note={String(list.length)} flush>
        {q.isPending && <div className="row" style={{ padding: "14px 18px" }} role="status">Loading…</div>}
        {!q.isPending && list.length === 0 && <div className="row" style={{ padding: "14px 18px", color: "var(--mu)" }}>No subscribers yet.</div>}
        {list.map((s) => (
          <div className="row" key={s.userId} style={{ padding: "14px 18px", flexWrap: "wrap" }}>
            <div className="g"><b>{s.username ?? `User ${s.userId}`}</b><span>{s.email}</span></div>
            <span className="pill ac">{s.plan.toUpperCase()}</span>
            <span className={`pill ${live(s) ? "ok" : "warn"}`}>{live(s) ? `until ${day(s.expiresAt)}` : "expired"}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ── Users & AZN ────────────────────────────────────────────────────── */
export function PortalUsers() {
  const qc = useQueryClient();
  const [term, setTerm] = useState("");
  const [amt, setAmt] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["sx-admin", "users", term], queryFn: () => customFetch<{ users: { id: number; username: string; email: string; role: string; aznBalance: number }[] }>(`/api/admin/sylo/users?q=${encodeURIComponent(term)}`) });
  const adj = useMutation({
    mutationFn: (id: number) => customFetch<{ aznBalance: number }>(`/api/admin/sylo/users/${id}/azn`, { method: "POST", body: JSON.stringify({ amount: Number(amt[id]), note: "portal adjustment" }) }),
    onSuccess: (_r, id) => { setAmt((p) => ({ ...p, [id]: "" })); setMsg("Balance updated."); void qc.invalidateQueries({ queryKey: ["sx-admin"] }); },
    onError: (e) => setMsg(errorMessage(e, "Couldn’t adjust.")),
  });
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Users & AZN" sub="Find a user. Use a negative amount to remove AZN." />
      <div className="fld"><div className="in" style={{ color: "var(--tx)" }}><input placeholder="Search username or email" value={term} onChange={(e) => setTerm(e.target.value)} /></div></div>
      {msg && <div className="note" role="status"><b>{msg}</b></div>}
      <Err q={q} />
      <Card title="Results" note={String(q.data?.users.length ?? "")} flush>
        {q.data?.users.map((u) => (
          <div className="row" key={u.id} style={{ padding: "14px 18px", flexWrap: "wrap", gap: 10 }}>
            <div className="g"><b>{u.username}</b><span>{u.email} · {u.role}</span></div>
            <span className="mono">{fmtAznUsd(u.aznBalance)}</span>
            <input className="in" style={{ width: 110, padding: "0 10px", height: 36, color: "var(--tx)" }} inputMode="decimal" placeholder="± AZN" value={amt[u.id] ?? ""} onChange={(e) => setAmt((p) => ({ ...p, [u.id]: e.target.value }))} aria-label={`AZN for ${u.username}`} />
            <button type="button" className="btn sm p" disabled={adj.isPending || !Number(amt[u.id])} onClick={() => adj.mutate(u.id)}>Apply</button>
          </div>
        ))}
        {q.data && q.data.users.length === 0 && <div className="row" style={{ padding: "14px 18px", color: "var(--mu)" }}>No users match.</div>}
      </Card>
    </div>
  );
}

/* ── Pricing & payment ──────────────────────────────────────────────── */
export function PortalPricing() {
  const qc = useQueryClient();
  const price = useQuery({ queryKey: ["sx-admin", "price"], queryFn: () => customFetch<{ pricing: { priceUsd: number; priceBdt: number; minAzn: number } }>("/api/sylo/credit/summary") });
  const payTo = useQuery({ queryKey: ["sx-admin", "payto"], queryFn: () => customFetch<{ bkash: string; nagad: string; binance: string; network: string }>("/api/admin/sylo/pay-to") });
  const plans = useQuery({ queryKey: ["sx-admin", "plans"], queryFn: () => customFetch<{ plans: { id: string; label: string; tiers: { months: number; usd: number; azn: number; wasUsd: number | null }[] }[] }>("/api/sylo/subscription/plans") });
  const [p, setP] = useState<{ usd: string; bdt: string; min: string } | null>(null);
  const [t, setT] = useState<{ bkash: string; nagad: string; binance: string; network: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const pr = price.data?.pricing;
  const pf = p ?? (pr ? { usd: String(pr.priceUsd), bdt: String(pr.priceBdt), min: String(pr.minAzn) } : null);
  const tf = t ?? payTo.data ?? null;
  const done = (m: string) => { setMsg(m); void qc.invalidateQueries({ queryKey: ["sx-admin"] }); void qc.invalidateQueries({ queryKey: ["sylo-credit"] }); };
  const savePrice = useMutation({ mutationFn: () => customFetch("/api/admin/sylo/credit/pricing", { method: "PUT", body: JSON.stringify({ priceUsd: Number(pf!.usd), priceBdt: Number(pf!.bdt), minAzn: Number(pf!.min) }) }), onSuccess: () => done("AZN price saved."), onError: (e) => setMsg(errorMessage(e, "Couldn’t save.")) });
  const savePay = useMutation({ mutationFn: () => customFetch("/api/admin/sylo/pay-to", { method: "PUT", body: JSON.stringify(tf) }), onSuccess: () => done("Payment details saved."), onError: (e) => setMsg(errorMessage(e, "Couldn’t save.")) });
  const F = ({ label, v, on }: { label: string; v: string; on: (x: string) => void }) => (
    <div className="fld"><label>{label}</label><div className="in" style={{ color: "var(--tx)" }}><input value={v} onChange={(e) => on(e.target.value)} autoComplete="off" /></div></div>
  );
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Pricing & payment" sub="Payments are manual: users send money, you verify, then approve the order." />
      {msg && <div className="note" role="status"><b>{msg}</b></div>}
      {pf && (
        <Card title="AZN price">
          <div className="two"><F label="USD per AZN" v={pf.usd} on={(x) => setP({ ...pf, usd: x })} /><F label="BDT per AZN" v={pf.bdt} on={(x) => setP({ ...pf, bdt: x })} /></div>
          <F label="Minimum order (AZN)" v={pf.min} on={(x) => setP({ ...pf, min: x })} />
          <button type="button" className="btn p" disabled={savePrice.isPending} onClick={() => savePrice.mutate()}>Save price</button>
        </Card>
      )}
      {tf && (
        <Card title="Where users pay">
          <F label="bKash number" v={tf.bkash} on={(x) => setT({ ...tf, bkash: x })} />
          <F label="Nagad number" v={tf.nagad} on={(x) => setT({ ...tf, nagad: x })} />
          <F label="Binance / USDT address" v={tf.binance} on={(x) => setT({ ...tf, binance: x })} />
          <F label="Network" v={tf.network} on={(x) => setT({ ...tf, network: x })} />
          <button type="button" className="btn p" disabled={savePay.isPending} onClick={() => savePay.mutate()}>Save payment details</button>
        </Card>
      )}
      <Card title="Subscription plans" note="read only" flush>
        {plans.data?.plans.map((pl) => (
          <div className="row" key={pl.id} style={{ padding: "14px 18px", flexWrap: "wrap" }}>
            <div className="g"><b>{pl.label}</b><span>{pl.tiers.map((x) => `${x.months}m $${x.usd}${x.wasUsd ? ` (was $${x.wasUsd})` : ""}`).join(" · ")}</span></div>
            <span className="mono">{pl.tiers.map((x) => x.azn).join(" / ")} AZN</span>
          </div>
        ))}
      </Card>
    </div>
  );
}

/* ── Action fees ────────────────────────────────────────────────────── */
interface Act { key: string; app: string; label: string; defaultCost: number; effectiveCost: number; override: { cost: number | null; enabled: boolean } | null }
export function PortalFees() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sx-admin", "fees"], queryFn: () => customFetch<{ actions: Act[] }>("/api/admin/credits/actions") });
  const [val, setVal] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: ({ key, cost }: { key: string; cost: number | null }) => customFetch(`/api/admin/credits/actions/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify({ cost }) }),
    onSuccess: () => { setMsg("Saved."); void qc.invalidateQueries({ queryKey: ["sx-admin", "fees"] }); },
    onError: (e) => setMsg(errorMessage(e, "Couldn’t save.")),
  });
  const list = (q.data?.actions ?? []).filter((a) => a.app === "sylo");
  return (
    <div className="stack t-rose">
      <Head eyebrow="Admin" title="Action fees" sub="Credits charged per Sylo action. 0 makes it free." />
      {msg && <div className="note" role="status"><b>{msg}</b></div>}
      <Err q={q} />
      <Card title="Sylo actions" note={String(list.length)} flush>
        {list.map((a) => (
          <div className="row" key={a.key} style={{ padding: "14px 18px", flexWrap: "wrap", gap: 10 }}>
            <div className="g"><b>{a.label}</b><span className="mono">{a.key} · default {a.defaultCost}</span></div>
            <input className="in" style={{ width: 80, padding: "0 10px", height: 36, color: "var(--tx)" }} inputMode="numeric" value={val[a.key] ?? String(a.effectiveCost)} onChange={(e) => setVal((p) => ({ ...p, [a.key]: e.target.value }))} aria-label={`Fee for ${a.label}`} />
            <button type="button" className="btn sm p" disabled={save.isPending} onClick={() => { const n = Number(val[a.key] ?? a.effectiveCost); if (Number.isInteger(n) && n >= 0) save.mutate({ key: a.key, cost: n }); else setMsg("Enter a whole number, 0 or more."); }}>Save</button>
          </div>
        ))}
      </Card>
    </div>
  );
}
