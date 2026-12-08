import { useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, Download, Pause, Play, Plus, Search, Trash2 } from "lucide-react";
import {
  downloadRevenueCsv, useAddNote, useAudit, useBills, useCreateOrder, useCustomer, useCustomers, useDeleteNote,
  useOrders, useOverview, useRevenue, useSetBillStatus, useSetCustomerPlan, useSetCustomerStatus, useSetOrderStatus,
  useSetTicket, useSupport, type Customer,
} from "@/lib/okas-platform-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat, StatRow, Tabs } from "@/components/coaching/okas/ui";
import { Area, Select } from "@/components/coaching/okas/form";
import { OKAS_PLAN_CATALOG, okasPlan } from "@ayzen/coaching-core";
import "@/styles/okas.css";

/**
 * Okas platform admin. For the Okas owner only (AYZEN admin/dev), never for a teacher's workspace.
 * Teachers are the customers: this is where their subscriptions, orders, payments and support are managed.
 */

const taka = (n: number | null | undefined) => (n == null ? "—" : `৳${n.toLocaleString("en-US")}`);
const planName = (k: string) => okasPlan(k)?.name ?? k;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) : "—");
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const PLAN_OPTIONS = OKAS_PLAN_CATALOG.filter((p) => !p.contactOnly);

type TabKey = "overview" | "customers" | "orders" | "revenue" | "support" | "audit";

function customerPill(c: Pick<Customer, "status" | "lapsed">) {
  if (c.status === "paused") return <Pill tone="muted">Paused</Pill>;
  if (c.lapsed) return <Pill tone="danger">Lapsed</Pill>;
  return <Pill tone="good">Active</Pill>;
}

function Bars({ items, label }: { items: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div role="img" aria-label={label} style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 120, paddingTop: 8 }}>
      {items.map((i) => (
        <div key={i.label} style={{ flex: 1, display: "grid", gap: 4, justifyItems: "center", alignContent: "end", height: "100%" }}>
          <span className="okas-hint" style={{ fontSize: 10 }}>{i.value ? taka(i.value) : ""}</span>
          <i style={{ display: "block", width: "100%", maxWidth: 38, height: `${Math.max(3, (i.value / max) * 78)}%`, borderRadius: 6, background: "var(--ok-accent)", opacity: i.value ? 1 : 0.25 }} />
          <span className="okas-hint" style={{ fontSize: 10 }}>{i.label}</span>
        </div>
      ))}
    </div>
  );
}

function Row({ children, onClick, label }: { children: ReactNode; onClick?: () => void; label?: string }) {
  return onClick ? (
    <button type="button" className="okas-row" onClick={onClick} aria-label={label} style={{ width: "100%", textAlign: "left", background: "none", border: 0, color: "inherit", cursor: "pointer", gap: 12 }}>{children}</button>
  ) : <div className="okas-row" style={{ gap: 12 }}>{children}</div>;
}

/* ---------------------------------------------------------------- overview */

function OverviewTab({ open, go }: { open: (id: number) => void; go: (t: TabKey) => void }) {
  const q = useOverview();
  if (q.isLoading) return <Loading rows={4} />;
  if (q.isError || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const { kpi, planMix, trend, attention, upsell } = q.data;
  return (
    <>
      <StatRow cols={4}>
        <Stat label="Customers" value={kpi.customers} hint={`${kpi.new30d} new in 30 days`} tone="accent" />
        <Stat label="Active" value={kpi.active} hint={`${kpi.paused} paused · ${kpi.lapsed} lapsed`} />
        <Stat label="Monthly recurring" value={taka(kpi.mrrBdt)} hint="live workspaces only" tone="accent" />
        <Stat label="Students on okass" value={kpi.students.toLocaleString("en-US")} hint="active enrolments" />
        <Stat label="Collected this month" value={taka(kpi.collectedThisMonth)} hint={`bills ${taka(kpi.billsCollected)} · orders ${taka(kpi.ordersCollected)}`} />
        <Stat label="Billed this month" value={taka(kpi.billedThisMonth)} hint="all bills, not void" />
        <Stat label="Outstanding" value={taka(kpi.outstandingBdt)} hint={`due bills ${taka(kpi.dueBills)} · pending orders ${taka(kpi.pendingOrdersBdt)}`} tone={kpi.outstandingBdt ? "warn" : undefined} />
        <Stat label="Open support" value={kpi.openTickets} hint={`${kpi.pendingOrders} orders waiting`} tone={kpi.openTickets ? "warn" : undefined} />
      </StatRow>

      <div className="okas-split">
        <Card title="Collected, last 6 months" sub="Paid bills plus paid orders, by month paid (Dhaka time).">
          <Bars label="Collected per month" items={trend.map((t) => ({ label: monthLabel(t.month), value: t.collectedBdt }))} />
        </Card>
        <Card title="Plan mix" sub="Customers and recurring revenue per plan.">
          {planMix.length === 0 ? <Empty title="No customers yet" /> : planMix.map((p) => (
            <div key={p.planKey} className="okas-row" style={{ justifyContent: "space-between" }}>
              <span>{p.planName}</span><span className="okas-hint">{p.customers} customer{p.customers === 1 ? "" : "s"} · {taka(p.mrrBdt)}</span>
            </div>
          ))}
        </Card>
      </div>

      <div className="okas-split">
        <Card title="Needs attention" sub="Lapsed, owing money, waiting orders or open tickets." right={<button className="okas-btn" data-size="sm" onClick={() => go("customers")}>All customers</button>}>
          {attention.length === 0 ? <Empty title="All clear" /> : attention.map((c) => (
            <Row key={c.id} onClick={() => open(c.id)} label={`Open ${c.name}`}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{c.name}</b>
                <div className="okas-hint">{c.ownerName} · {planName(c.planKey)}</div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {c.lapsed && c.status !== "paused" && <Pill tone="danger">Lapsed</Pill>}
                {c.dueBdt > 0 && <Pill tone="warn">{taka(c.dueBdt)} due</Pill>}
                {c.pendingOrders > 0 && <Pill tone="info">{c.pendingOrders} order</Pill>}
                {c.openTickets > 0 && <Pill tone="warn">{c.openTickets} ticket</Pill>}
              </div>
            </Row>
          ))}
        </Card>
        <Card title="Upgrade leads" sub="Teachers at 90% or more of their plan's student limit.">
          {upsell.length === 0 ? <Empty title="Nobody near their limit" /> : upsell.map((c) => (
            <Row key={c.id} onClick={() => open(c.id)} label={`Open ${c.name}`}>
              <div style={{ flex: 1 }}><b>{c.name}</b><div className="okas-hint">{c.ownerName} · {c.planName}</div></div>
              <Pill tone={(c.usedPct ?? 0) > 100 ? "danger" : "warn"}>{c.students}/{c.limit} · {c.usedPct}%</Pill>
            </Row>
          ))}
        </Card>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- customers */

function CustomersTab({ open }: { open: (id: number) => void }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [plan, setPlan] = useState("all");
  const [sort, setSort] = useState("new");
  const [offset, setOffset] = useState(0);
  const list = useCustomers({ q: q.trim(), status, plan, sort, offset });
  const reset = (fn: () => void) => { fn(); setOffset(0); };
  const d = list.data;
  return (
    <Card title="Customers" sub="Every teacher with an okass workspace." right={d ? <span className="okas-hint">{d.total} found</span> : null}>
      <div className="okas-row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div style={{ flex: 1, minWidth: 200, position: "relative" }}>
          <Search size={14} aria-hidden style={{ position: "absolute", left: 10, top: 12, opacity: 0.6 }} />
          <input className="okas-input" style={{ paddingLeft: 30 }} placeholder="Search name, email or workspace" aria-label="Search customers" value={q} onChange={(e) => reset(() => setQ(e.target.value))} />
        </div>
        <Select id="f-status" ariaLabel="Status" value={status} onChange={(v) => reset(() => setStatus(v))}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="lapsed">Lapsed</option><option value="paused">Paused</option>
        </Select>
        <Select id="f-plan" ariaLabel="Plan" value={plan} onChange={(v) => reset(() => setPlan(v))}>
          <option value="all">All plans</option>{OKAS_PLAN_CATALOG.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
        </Select>
        <Select id="f-sort" ariaLabel="Sort" value={sort} onChange={(v) => reset(() => setSort(v))}>
          <option value="new">Newest</option><option value="name">Name</option><option value="students">Most students</option><option value="mrr">Highest plan value</option><option value="due">Most owed</option>
        </Select>
      </div>
      {list.isLoading ? <Loading rows={5} /> : list.isError || !d ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : d.customers.length === 0 ? (
        <Empty title="No customers match">Try a different search or filter.</Empty>
      ) : (
        <div style={{ marginTop: 8 }}>
          {d.customers.map((c) => (
            <Row key={c.id} onClick={() => open(c.id)} label={`Open ${c.name}`}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{c.name}</b>
                <div className="okas-hint">{c.ownerName ?? "No owner"}{c.ownerEmail ? ` · ${c.ownerEmail}` : ""}</div>
              </div>
              <div className="okas-hint" style={{ textAlign: "right" }}>{planName(c.planKey)}<br />{c.students} students</div>
              <div style={{ width: 80, textAlign: "right" }}><b>{taka(c.mrrBdt)}</b><div className="okas-hint">{c.dueBdt ? `${taka(c.dueBdt)} due` : "paid up"}</div></div>
              {customerPill(c)}
            </Row>
          ))}
          <div className="okas-row" style={{ justifyContent: "space-between", marginTop: 8 }}>
            <button className="okas-btn" data-size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - d.limit))}>Previous</button>
            <span className="okas-hint">{offset + 1}–{Math.min(offset + d.limit, d.total)} of {d.total}</span>
            <button className="okas-btn" data-size="sm" disabled={offset + d.limit >= d.total} onClick={() => setOffset(offset + d.limit)}>Next</button>
          </div>
        </div>
      )}
    </Card>
  );
}

function CustomerPanel({ id, back }: { id: number; back: () => void }) {
  const q = useCustomer(id);
  const setStatus = useSetCustomerStatus();
  const setPlan = useSetCustomerPlan();
  const addNote = useAddNote();
  const delNote = useDeleteNote();
  const createOrder = useCreateOrder();
  const setOrder = useSetOrderStatus();
  const setBill = useSetBillStatus();
  const [note, setNote] = useState("");
  const [planKey, setPlanKey] = useState("");
  const [confirmPause, setConfirmPause] = useState(false);
  const [orderPlan, setOrderPlan] = useState("go");
  const [orderAmount, setOrderAmount] = useState("");

  if (q.isLoading) return <Loading rows={4} />;
  if (q.isError || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const { customer: c, subscriptions, bills, orders, members, tickets, notes, audit } = q.data;
  const err = setStatus.error ?? setPlan.error ?? addNote.error ?? createOrder.error ?? setOrder.error ?? setBill.error ?? null;

  return (
    <>
      <button type="button" className="okas-btn" data-variant="ghost" data-size="sm" onClick={back}><ArrowLeft size={14} /> All customers</button>
      <PageHead eyebrow={`Customer #${c.id}`} title={c.name} sub={`${c.ownerName ?? "No owner"}${c.ownerEmail ? ` · ${c.ownerEmail}` : ""} · joined ${when(c.createdAt)}`}
        actions={<>
          {customerPill(c)}
          {c.status === "active"
            ? <button className="okas-btn" onClick={() => setConfirmPause(true)}><Pause size={14} /> Pause</button>
            : <button className="okas-btn" data-variant="primary" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: c.id, status: "active" })}><Play size={14} /> Resume</button>}
        </>} />

      {confirmPause && (
        <Card tone="warn" title="Pause this workspace?" sub="Their data stays. Changes are switched off until you resume.">
          <div className="okas-row" style={{ gap: 8 }}>
            <button className="okas-btn" data-variant="primary" disabled={setStatus.isPending}
              onClick={() => setStatus.mutate({ id: c.id, status: "paused" }, { onSuccess: () => setConfirmPause(false) })}>Pause workspace</button>
            <button className="okas-btn" onClick={() => setConfirmPause(false)}>Cancel</button>
          </div>
        </Card>
      )}
      {err && <ErrorNote error={err} />}

      <StatRow cols={4}>
        <Stat label="Plan" value={planName(c.planKey)} hint={`period ends ${when(c.periodEnd)}`} tone="accent" />
        <Stat label="Students" value={c.students} hint={`${c.members} team member${c.members === 1 ? "" : "s"}`} />
        <Stat label="Plan value" value={taka(c.mrrBdt)} hint="this period's bill" />
        <Stat label="Owes" value={taka(c.dueBdt)} hint={c.dueBdt ? "unpaid bills" : "nothing due"} tone={c.dueBdt ? "warn" : undefined} />
      </StatRow>

      <div className="okas-split">
        <Card title="Change plan" sub="Applies immediately, same rules as the teacher's own screen.">
          <div className="okas-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Select id="cp" ariaLabel="New plan" value={planKey || c.planKey} onChange={setPlanKey}>
              {PLAN_OPTIONS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </Select>
            <button className="okas-btn" data-variant="primary" disabled={setPlan.isPending || !planKey || planKey === c.planKey}
              onClick={() => setPlan.mutate({ id: c.id, planKey }, { onSuccess: () => setPlanKey("") })}>{setPlan.isPending ? "Saving…" : "Switch plan"}</button>
          </div>
          <p className="okas-hint">Over 300 students (Corpo)? Agree the price, then record it as an order below.</p>
        </Card>
        <Card title="Record an order" sub="Amount defaults to the plan price at their student count.">
          <div className="okas-row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Select id="op" ariaLabel="Order plan" value={orderPlan} onChange={setOrderPlan}>
              {OKAS_PLAN_CATALOG.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </Select>
            {orderPlan === "corpo" && (
              <input className="okas-input" style={{ width: 130 }} inputMode="numeric" aria-label="Agreed amount in taka" placeholder="Agreed ৳" value={orderAmount} onChange={(e) => setOrderAmount(e.target.value)} />
            )}
            <button className="okas-btn" disabled={createOrder.isPending || (orderPlan === "corpo" && !orderAmount.trim())}
              onClick={() => createOrder.mutate({ workspaceId: c.id, planKey: orderPlan, ...(orderPlan === "corpo" ? { amount: Number(orderAmount) } : {}) }, { onSuccess: () => setOrderAmount("") })}>
              <Plus size={14} /> Add order
            </button>
          </div>
        </Card>
      </div>

      <Card title="Orders" flush>
        {orders.length === 0 ? <Empty title="No orders" /> : orders.map((o) => (
          <Row key={o.id}>
            <div style={{ flex: 1 }}><b>{planName(o.planKey)}</b><div className="okas-hint">ordered {when(o.orderedOn)}{o.paidOn ? ` · paid ${when(o.paidOn)}` : ""}{o.note ? ` · ${o.note}` : ""}</div></div>
            <b>{taka(o.amount)}</b>
            <Pill tone={o.status === "paid" ? "good" : o.status === "cancelled" ? "muted" : "warn"}>{o.status}</Pill>
            {o.status === "pending" && <button className="okas-btn" data-size="sm" onClick={() => setOrder.mutate({ id: o.id, status: "paid" })}>Mark paid</button>}
          </Row>
        ))}
      </Card>

      <Card title="Bills" flush>
        {bills.length === 0 ? <Empty title="No bills yet" /> : bills.map((b) => (
          <Row key={b.id}>
            <div style={{ flex: 1 }}><b>{when(b.periodStart)}</b><div className="okas-hint">{b.studentCount} students · base {taka(b.baseBdt)}{b.extraBdt ? ` + ${taka(b.extraBdt)} extra` : ""}{b.note ? ` · ${b.note}` : ""}</div></div>
            <b>{taka(b.totalBdt)}</b>
            <Pill tone={b.status === "paid" ? "good" : b.status === "void" ? "muted" : "warn"}>{b.status}</Pill>
            {b.status === "due" && <button className="okas-btn" data-size="sm" onClick={() => setBill.mutate({ id: b.id, status: "paid" })}>Mark paid</button>}
            {b.status === "due" && <button className="okas-btn" data-size="sm" data-variant="ghost" onClick={() => setBill.mutate({ id: b.id, status: "void" })}>Void</button>}
          </Row>
        ))}
      </Card>

      <div className="okas-split">
        <Card title="Internal notes" sub="Only the Okas team sees these.">
          <Area id="note" label="New note" value={note} onChange={setNote} rows={2} maxLength={2000} placeholder="Called on Friday, will pay by bKash…" />
          <button className="okas-btn" data-size="sm" style={{ marginTop: 6 }} disabled={!note.trim() || addNote.isPending}
            onClick={() => addNote.mutate({ id: c.id, body: note }, { onSuccess: () => setNote("") })}>Add note</button>
          {notes.map((n) => (
            <div key={n.id} className="okas-row" style={{ alignItems: "flex-start", gap: 8 }}>
              <div style={{ flex: 1 }}><p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{n.body}</p><span className="okas-hint">{n.author ?? "Okas team"} · {when(n.createdAt)}</span></div>
              <button className="okas-btn" data-size="sm" data-variant="ghost" aria-label="Delete note" onClick={() => delNote.mutate({ id: c.id, noteId: n.id })}><Trash2 size={12} /></button>
            </div>
          ))}
        </Card>
        <Card title="Team and support">
          {members.map((m) => <div key={m.userId} className="okas-row" style={{ justifyContent: "space-between" }}><span>{m.name ?? `User ${m.userId}`}<span className="okas-hint"> {m.email}</span></span><Pill tone={m.role === "owner" ? "info" : "muted"}>{m.role}</Pill></div>)}
          {tickets.map((t) => <div key={t.id} className="okas-row" style={{ justifyContent: "space-between" }}><span>{t.subject}</span><Pill tone={t.status === "closed" ? "muted" : "warn"}>{t.status}</Pill></div>)}
          {subscriptions.length > 0 && <p className="okas-hint" style={{ marginTop: 8 }}>Plan history: {subscriptions.map((s) => `${planName(s.planKey)} (${s.status})`).join(" → ")}</p>}
        </Card>
      </div>

      <Card title="Recent activity" flush>
        {audit.length === 0 ? <Empty title="No activity yet" /> : audit.map((a) => (
          <div key={a.id} className="okas-row" style={{ justifyContent: "space-between" }}><code>{a.action}</code><span className="okas-hint">{when(a.createdAt)}</span></div>
        ))}
      </Card>
    </>
  );
}

/* ---------------------------------------------------------------- orders */

function OrdersTab({ open }: { open: (id: number) => void }) {
  const [status, setStatus] = useState("pending");
  const [q, setQ] = useState("");
  const orders = useOrders({ status, q: q.trim() });
  const setOrder = useSetOrderStatus();
  const bills = useBills(status === "paid" ? "paid" : "due");
  const setBill = useSetBillStatus();
  const d = orders.data;
  const count = (s: string) => d?.totals.find((t) => t.status === s);
  return (
    <>
      <StatRow cols={3}>
        <Stat label="Waiting orders" value={count("pending")?.n ?? 0} hint={taka(count("pending")?.amountBdt ?? 0)} tone={count("pending")?.n ? "warn" : undefined} />
        <Stat label="Paid orders" value={count("paid")?.n ?? 0} hint={taka(count("paid")?.amountBdt ?? 0)} tone="accent" />
        <Stat label="Cancelled" value={count("cancelled")?.n ?? 0} hint={taka(count("cancelled")?.amountBdt ?? 0)} />
      </StatRow>
      <Card title="Subscription orders" sub="Newest first, waiting orders on top."
        right={<Tabs tabs={[{ key: "pending", label: "Waiting" }, { key: "paid", label: "Paid" }, { key: "cancelled", label: "Cancelled" }, { key: "all", label: "All" }]} value={status as "all"} onChange={setStatus} />}>
        <input className="okas-input" placeholder="Search customer or plan" aria-label="Search orders" value={q} onChange={(e) => setQ(e.target.value)} />
        {orders.isLoading ? <Loading rows={4} /> : orders.isError || !d ? <ErrorNote error={orders.error} onRetry={() => void orders.refetch()} /> : d.orders.length === 0 ? <Empty title="No orders here" /> : d.orders.map((o) => (
          <Row key={o.id}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button type="button" className="okas-btn" data-variant="ghost" data-size="sm" onClick={() => open(o.workspaceId)} style={{ padding: 0, fontWeight: 650 }}>{o.workspaceName}</button>
              <div className="okas-hint">{planName(o.planKey)}{o.teacherName ? ` · for ${o.teacherName}` : ""} · ordered {when(o.orderedOn)}{o.status === "pending" ? ` (${o.ageDays}d ago)` : ""}{o.note ? ` · ${o.note}` : ""}</div>
            </div>
            <b>{taka(o.amount)}</b>
            <Pill tone={o.status === "paid" ? "good" : o.status === "cancelled" ? "muted" : "warn"}>{o.status}</Pill>
            {o.status === "pending" && <>
              <button className="okas-btn" data-size="sm" data-variant="primary" disabled={setOrder.isPending} onClick={() => setOrder.mutate({ id: o.id, status: "paid" })}>Mark paid</button>
              <button className="okas-btn" data-size="sm" data-variant="ghost" disabled={setOrder.isPending} onClick={() => setOrder.mutate({ id: o.id, status: "cancelled" })}>Cancel</button>
            </>}
          </Row>
        ))}
        {setOrder.isError && <ErrorNote error={setOrder.error} />}
      </Card>

      <Card title={status === "paid" ? "Paid monthly bills" : "Monthly bills still due"} sub="Bills teachers generate each month from their plan.">
        {bills.isLoading ? <Loading rows={3} /> : (bills.data?.bills ?? []).length === 0 ? <Empty title="No bills here" /> : bills.data!.bills.map((b) => (
          <Row key={b.id}>
            <div style={{ flex: 1 }}><b>{b.workspaceName}</b><div className="okas-hint">{when(b.periodStart)} · {b.studentCount} students{b.paidAt ? ` · paid ${when(b.paidAt)}` : b.dueOn ? ` · due ${when(b.dueOn)}` : ""}</div></div>
            <b>{taka(b.totalBdt)}</b>
            {b.status === "due" && <button className="okas-btn" data-size="sm" disabled={setBill.isPending} onClick={() => setBill.mutate({ id: b.id, status: "paid" })}>Mark paid</button>}
          </Row>
        ))}
      </Card>
    </>
  );
}

/* ---------------------------------------------------------------- revenue */

function RevenueTab({ open }: { open: (id: number) => void }) {
  const [months, setMonths] = useState(12);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const q = useRevenue(months);
  if (q.isLoading) return <Loading rows={4} />;
  if (q.isError || !q.data) return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  const { series, topCustomers, byPlan } = q.data;
  const total = series.reduce((n, s) => n + s.collectedBdt, 0);
  const billed = series.reduce((n, s) => n + s.billedBdt, 0);
  return (
    <>
      <StatRow cols={3}>
        <Stat label={`Collected, ${months} months`} value={taka(total)} tone="accent" hint="paid bills + paid orders" />
        <Stat label="Billed" value={taka(billed)} hint="bills issued, not void" />
        <Stat label="Still outstanding" value={taka(series.reduce((n, s) => n + s.outstandingBdt, 0))} hint="unpaid bills in range" tone="warn" />
      </StatRow>
      <Card title="Revenue by month" sub="Collected is counted in the month it was paid."
        right={<div className="okas-row" style={{ gap: 6 }}>
          <Select id="rm" ariaLabel="Range" value={String(months)} onChange={(v) => setMonths(Number(v))}><option value="6">6 months</option><option value="12">12 months</option><option value="24">24 months</option></Select>
          <button className="okas-btn" onClick={() => void downloadRevenueCsv().catch((e: Error) => setExportErr(e.message))}><Download size={14} /> Export CSV</button>
        </div>}>
        <Bars label="Collected per month" items={series.map((s) => ({ label: monthLabel(s.month), value: s.collectedBdt }))} />
        {exportErr && <p role="alert" className="okas-err">{exportErr}</p>}
        <div className="okas-tablewrap" tabIndex={0} role="region" aria-label="Revenue table">
          <table className="okas-compare">
            <thead><tr><th scope="col">Month</th><th scope="col">Billed</th><th scope="col">Bills paid</th><th scope="col">Orders paid</th><th scope="col">Collected</th><th scope="col">Outstanding</th></tr></thead>
            <tbody>{[...series].reverse().map((s) => (
              <tr key={s.month}><th scope="row">{monthLabel(s.month)}</th><td>{taka(s.billedBdt)}</td><td>{taka(s.billsCollectedBdt)}</td><td>{taka(s.ordersCollectedBdt)}</td><td><b>{taka(s.collectedBdt)}</b></td><td>{taka(s.outstandingBdt)}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="okas-hint">If you record an order for something that is also on a monthly bill, mark only one of them paid so it is not counted twice.</p>
      </Card>
      <div className="okas-split">
        <Card title="Top customers" sub="Lifetime paid.">
          {topCustomers.filter((c) => c.lifetimeBdt > 0).length === 0 ? <Empty title="No payments yet" /> : topCustomers.filter((c) => c.lifetimeBdt > 0).map((c) => (
            <Row key={c.id} onClick={() => open(c.id)} label={`Open ${c.name}`}><div style={{ flex: 1 }}><b>{c.name}</b><div className="okas-hint">{c.ownerName}</div></div><b>{taka(c.lifetimeBdt)}</b></Row>
          ))}
        </Card>
        <Card title="Recurring revenue by plan" sub="Active workspaces only.">
          {byPlan.map((p) => <div key={p.planKey} className="okas-row" style={{ justifyContent: "space-between" }}><span>{p.planName}</span><span className="okas-hint">{p.customers} · <b>{taka(p.mrrBdt)}</b></span></div>)}
        </Card>
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- support + audit */

function SupportTab({ open }: { open: (id: number) => void }) {
  const [status, setStatus] = useState("open");
  const q = useSupport(status);
  const act = useSetTicket();
  const [reply, setReply] = useState<Record<number, string>>({});
  return (
    <Card title="Support requests" sub="From teachers, across every workspace."
      right={<Tabs tabs={[{ key: "open", label: "Open" }, { key: "pending", label: "Pending" }, { key: "closed", label: "Closed" }, { key: "all", label: "All" }]} value={status as "all"} onChange={setStatus} />}>
      {q.isLoading ? <Loading rows={3} /> : q.isError || !q.data ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.tickets.length === 0 ? <Empty title="Inbox zero" /> : q.data.tickets.map((t) => (
        <div key={t.id} className="okas-row" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <b>{t.subject}</b> {t.priority === "high" && <Pill tone="danger">high</Pill>}
            <div className="okas-hint"><button type="button" className="okas-btn" data-variant="ghost" data-size="sm" style={{ padding: 0 }} onClick={() => open(t.workspaceId)}>{t.workspaceName}</button> · {t.category} · {when(t.createdAt)}</div>
            <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{t.body}</p>
            {t.resolution && <p className="okas-hint">Resolution: {t.resolution}</p>}
            {t.status !== "closed" && <Area id={`r-${t.id}`} label="Resolution note" rows={2} value={reply[t.id] ?? ""} onChange={(v) => setReply({ ...reply, [t.id]: v })} maxLength={1000} />}
          </div>
          <Pill tone={t.status === "closed" ? "muted" : "warn"}>{t.status}</Pill>
          {t.status !== "closed" ? <>
            <button className="okas-btn" data-size="sm" data-variant="primary" disabled={act.isPending} onClick={() => act.mutate({ id: t.id, status: "closed", resolution: reply[t.id] })}>Close</button>
            {t.status === "open" && <button className="okas-btn" data-size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: t.id, status: "pending", resolution: reply[t.id] })}>Mark pending</button>}
          </> : <button className="okas-btn" data-size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: t.id, status: "open" })}>Reopen</button>}
        </div>
      ))}
      {act.isError && <ErrorNote error={act.error} />}
    </Card>
  );
}

function AuditTab() {
  const [platformOnly, setPlatformOnly] = useState(true);
  const q = useAudit(platformOnly);
  return (
    <Card title="Audit log" sub={platformOnly ? "Actions the Okas team took on customer workspaces." : "Everything recorded across all workspaces."}
      right={<Tabs tabs={[{ key: "p", label: "Okas team" }, { key: "a", label: "Everything" }]} value={platformOnly ? "p" : "a"} onChange={(v) => setPlatformOnly(v === "p")} />}>
      {q.isLoading ? <Loading rows={4} /> : q.isError || !q.data ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.events.length === 0 ? <Empty title="Nothing recorded yet" /> : q.data.events.map((e) => (
        <div key={e.id} className="okas-row" style={{ gap: 12, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}><code>{e.action}</code><div className="okas-hint">{e.workspaceName ?? `Workspace ${e.workspaceId}`} · {e.actor ?? "system"}</div></div>
          <span className="okas-hint">{when(e.createdAt)}</span>
        </div>
      ))}
    </Card>
  );
}

/* ---------------------------------------------------------------- page */

export default function OkasPlatformAdmin() {
  const [tab, setTab] = useState<TabKey>("overview");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const ov = useOverview();
  const open = (id: number) => { setCustomerId(id); setTab("customers"); };
  const k = ov.data?.kpi;

  return (
    <div className="okas" data-embedded="true" style={{ padding: "4px 0" }}>
      <PageHead eyebrow="Okas · platform admin" title="Customers and revenue"
        sub="Your teachers are the customers. Manage their subscriptions, orders, payments and support in one place. Only AYZEN admins can see this." />
      {k && (k.lapsed > 0 || k.pendingOrders > 0) && (
        <Card tone="warn">
          <div className="okas-row" style={{ gap: 10 }}>
            <AlertTriangle size={16} aria-hidden />
            <span>{k.lapsed > 0 && `${k.lapsed} lapsed customer${k.lapsed > 1 ? "s" : ""}. `}{k.pendingOrders > 0 && `${k.pendingOrders} order${k.pendingOrders > 1 ? "s" : ""} waiting for payment.`}</span>
          </div>
        </Card>
      )}
      <Tabs<TabKey> value={tab} onChange={(t) => { setTab(t); if (t !== "customers") setCustomerId(null); }}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "customers", label: "Customers", count: k?.customers },
          { key: "orders", label: "Orders", count: k?.pendingOrders || undefined },
          { key: "revenue", label: "Revenue" },
          { key: "support", label: "Support", count: k?.openTickets || undefined },
          { key: "audit", label: "Audit" },
        ]} />
      {tab === "overview" && <OverviewTab open={open} go={setTab} />}
      {tab === "customers" && (customerId != null ? <CustomerPanel id={customerId} back={() => setCustomerId(null)} /> : <CustomersTab open={setCustomerId} />)}
      {tab === "orders" && <OrdersTab open={open} />}
      {tab === "revenue" && <RevenueTab open={open} />}
      {tab === "support" && <SupportTab open={open} />}
      {tab === "audit" && <AuditTab />}
    </div>
  );
}
