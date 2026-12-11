import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Banknote, BookOpen, Inbox, LifeBuoy, Users, Wallet } from "lucide-react";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Field, Select, Text } from "@/components/coaching/okas/form";
import { useAddCost, useAdminOverview, useCosts, useDeleteCost, useSupportTickets, useUpdateSupportTicket } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const countOf = (rows: { status: string; n: number }[] | undefined, statuses: string[]) =>
  (rows ?? []).filter((r) => statuses.includes(r.status)).reduce((n, r) => n + r.n, 0);

/**
 * Owner/teacher admin portal: the money and queue view that is not any single batch.
 * Revenue is invoice-sum only. Costs have no table yet, so the page says so rather
 * than inventing a net number.
 */
export default function AdminPortal({ initialTab = "overview" }: { initialTab?: "overview" | "money" | "support" } = {}) {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const [range, setRange] = useState<"30" | "90">("30");
  const days = range === "90" ? 90 : 30;
  const overview = useAdminOverview(days);
  const costList = useCosts(days);
  const addCost = useAddCost();
  const delCost = useDeleteCost();
  const [tab, setTab] = useState<"overview" | "money" | "support">(initialTab);
  // The /admin route owns the tab in its URL (/admin/money); follow it.
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const [cost, setCost] = useState({ incurredOn: new Date().toISOString().slice(0, 10), category: "other", amount: "", note: "" });
  const tickets = useSupportTickets();
  const decide = useUpdateSupportTicket();

  if (overview.isLoading) return <Loading rows={4} />;
  if (overview.isError) return <ErrorNote onRetry={() => overview.refetch()}>Admin overview load hoyni.</ErrorNote>;
  const d = overview.data;
  if (!d) return null;

  const pendingAbsence = countOf(d.requests.absence, ["pending"]);
  const pendingBackup = countOf(d.requests.backup, ["pending"]);
  const openTickets = countOf(d.support, ["open", "pending"]);

  return (
    <>
      <PageHead
        eyebrow="Admin"
        title="Coaching admin"
        sub={`Window ${d.window.from} → ${d.window.to} · plan ${d.plan?.name ?? "none"}`}
        actions={<><Link href="/coaching/plans" className="okas-btn">Plans</Link><Link href="/coaching/requests" className="okas-btn">Requests</Link></>}
      />

      <div className="okas-toolbar">
        <button type="button" className="okas-btn" data-size="sm" data-variant={range === "30" ? "primary" : undefined} onClick={() => setRange("30")}>30 days</button>
        <button type="button" className="okas-btn" data-size="sm" data-variant={range === "90" ? "primary" : undefined} onClick={() => setRange("90")}>90 days</button>
        <span className="okas-hint">Server default window: last 30 days.</span>
      </div>

      <div className="okas-kpis">
        <div className="okas-kpi"><div className="okas-kpi-k"><Users size={13} /> Students</div><div className="okas-kpi-v">{d.students}</div><div className="okas-kpi-h">{d.activeEnrollments} active enrollments</div></div>
        <div className="okas-kpi" data-tone="good"><div className="okas-kpi-k"><Banknote size={13} /> Collected</div><div className="okas-kpi-v">{taka(d.payments.collectedBdt)}</div><div className="okas-kpi-h">invoice sum, all time</div></div>
        <div className="okas-kpi" data-tone={d.payments.outstandingBdt > 0 ? "warn" : "good"}><div className="okas-kpi-k"><Wallet size={13} /> Outstanding</div><div className="okas-kpi-v">{d.payments.outstandingBdt > 0 ? taka(d.payments.outstandingBdt) : "Clear"}</div><div className="okas-kpi-h">not paid / not void</div></div>
        <div className="okas-kpi"><div className="okas-kpi-k"><Inbox size={13} /> Requests</div><div className="okas-kpi-v">{pendingAbsence + pendingBackup}</div><div className="okas-kpi-h">{pendingAbsence} absence · {pendingBackup} backup</div></div>
        <div className="okas-kpi"><div className="okas-kpi-k"><LifeBuoy size={13} /> Support</div><div className="okas-kpi-v">{openTickets}</div><div className="okas-kpi-h">open or pending</div></div>
      </div>

      <div className="okas-tabs" role="tablist">
        {([["overview", "Overview"], ["money", "Revenue & cost"], ["support", "Support"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-active={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === "money" && (
        <>
          <div className="okas-kpis">
            <div className="okas-kpi" data-tone="good"><div className="okas-kpi-k">Revenue · {days}d</div><div className="okas-kpi-v">{taka(d.costs.collectedInWindowBdt)}</div><div className="okas-kpi-h">paid invoices in window</div></div>
            <div className="okas-kpi" data-tone="warn"><div className="okas-kpi-k">Cost · {days}d</div><div className="okas-kpi-v">{taka(d.costs.totalBdt)}</div><div className="okas-kpi-h">{d.costs.byCategory.length} categories</div></div>
            <div className="okas-kpi" data-tone={d.costs.netBdt >= 0 ? "good" : "danger"}><div className="okas-kpi-k">Net</div><div className="okas-kpi-v">{d.costs.netBdt < 0 ? "-" : ""}{taka(Math.abs(d.costs.netBdt))}</div><div className="okas-kpi-h">revenue − cost</div></div>
          </div>
          <div className="okas-cols">
            <section className="okas-card">
              <div className="okas-card-head"><div className="okas-card-title">Add a cost</div></div>
              <form className="okas-card-body" onSubmit={(e) => { e.preventDefault(); const amount = Number(cost.amount); if (!Number.isInteger(amount) || amount < 0) return; addCost.mutate({ incurredOn: cost.incurredOn, category: cost.category, amount, note: cost.note || undefined }, { onSuccess: () => setCost((c) => ({ ...c, amount: "", note: "" })) }); }}>
                <Field id="cost-date" label="Date"><Text id="cost-date" type="date" value={cost.incurredOn} onChange={(v) => setCost((c) => ({ ...c, incurredOn: v }))} /></Field>
                <Field id="cost-cat" label="Category"><Select id="cost-cat" value={cost.category} onChange={(v) => setCost((c) => ({ ...c, category: v }))}>{d.costs.categories.map((c) => <option key={c} value={c}>{c}</option>)}</Select></Field>
                <Field id="cost-amt" label="Amount (৳)"><Text id="cost-amt" inputMode="numeric" value={cost.amount} onChange={(v) => setCost((c) => ({ ...c, amount: v.replace(/\D/g, "") }))} placeholder="e.g. 5000" /></Field>
                <Field id="cost-note" label="Note"><Text id="cost-note" value={cost.note} onChange={(v) => setCost((c) => ({ ...c, note: v }))} placeholder="optional" /></Field>
                <button type="submit" className="okas-btn" data-variant="primary" disabled={addCost.isPending || !cost.amount}>{addCost.isPending ? "Saving…" : "Add cost"}</button>
                {addCost.isError && <p role="alert" className="okas-err">{(addCost.error as Error).message}</p>}
              </form>
            </section>
            <section className="okas-card">
              <div className="okas-card-head"><div className="okas-card-title">Costs by category</div></div>
              <div className="okas-card-body">
                {d.costs.byCategory.length === 0 && <p className="okas-hint">No cost logged in this window.</p>}
                {d.costs.byCategory.map((c) => <div className="okas-rowline" key={c.category}><span className="okas-rowline-k">{c.category} · {c.n}</span><span className="okas-rowline-v">{taka(c.amount)}</span></div>)}
              </div>
            </section>
          </div>
          <section className="okas-card" style={{ marginTop: 12 }}>
            <div className="okas-card-head"><div className="okas-card-title">Cost entries</div><span className="okas-card-sub">{costList.data?.costs.length ?? 0}</span></div>
            {costList.isLoading && <Loading rows={2} />}
            {costList.data && costList.data.costs.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>Nothing logged yet.</p>}
            {costList.data && costList.data.costs.map((c) => (
              <div className="okas-rowline" key={c.id} style={{ padding: "8px 14px" }}>
                <span className="okas-rowline-k">{c.incurredOn} · {c.category}{c.note ? ` · ${c.note}` : ""}</span>
                <span className="okas-rowline-v">{taka(c.amount)} <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={delCost.isPending} onClick={() => delCost.mutate(c.id)}>Remove</button></span>
              </div>
            ))}
          </section>
        </>
      )}

      {tab === "overview" && (<>
      <section className="okas-card" style={{ marginBottom: 12 }}>
        <div className="okas-card-head"><div className="okas-card-title">Teacher &amp; workspace</div></div>
        <div className="okas-card-body">
          <div className="okas-rowline"><span className="okas-rowline-k">Workspace</span><span className="okas-rowline-v">{d.owner?.workspace ?? "—"}</span></div>
          <div className="okas-rowline"><span className="okas-rowline-k">Owner</span><span className="okas-rowline-v">{d.owner?.username ?? "—"}{d.owner?.email ? ` · ${d.owner.email}` : ""}</span></div>
          <div className="okas-rowline"><span className="okas-rowline-k">Your role</span><span className="okas-rowline-v">{role ?? "—"}</span></div>
        </div>
      </section>
      <div className="okas-cols">
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">Payments by status</div><span className="okas-card-sub">{taka(d.payments.collectedBdt)} collected</span></div>
          <div className="okas-table">
            <div className="okas-table-head" data-cols="pay"><span>Status</span><span>Count</span><span>Amount</span><span>Paid</span></div>
            {d.payments.byStatus.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No invoice yet.</p>}
            {d.payments.byStatus.map((r) => (
              <div className="okas-table-row" data-cols="pay" key={r.status}>
                <span><Pill tone={r.status === "paid" ? "good" : r.status === "void" ? "muted" : "warn"}>{r.status}</Pill></span>
                <span>{r.n}</span>
                <span>{taka(r.amount)}</span>
                <span>{taka(r.paid)}</span>
              </div>
            ))}
          </div>
          <div className="okas-card-body">
            <p className="okas-hint" style={{ margin: 0 }}>{d.revenueNote}</p>
          </div>
        </section>

        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">Plan &amp; capacity</div><Link href="/coaching/subscription" className="okas-btn" data-size="sm">Manage</Link></div>
          <div className="okas-card-body">
            {d.plan ? (
              <>
                <div className="okas-rowline"><span className="okas-rowline-k">Plan</span><span className="okas-rowline-v">{d.plan.name}</span></div>
                <div className="okas-rowline"><span className="okas-rowline-k">Price</span><span className="okas-rowline-v">{d.plan.priceBdt != null ? taka(d.plan.priceBdt) : "not set"}</span></div>
                <div className="okas-rowline"><span className="okas-rowline-k">Student cap</span><span className="okas-rowline-v">{d.plan.studentLimit != null ? d.plan.studentLimit : "not set"}</span></div>
                <div className="okas-rowline"><span className="okas-rowline-k">In use</span><span className="okas-rowline-v">{d.students}{d.plan.studentLimit ? ` / ${d.plan.studentLimit}` : ""}</span></div>
              </>
            ) : <p className="okas-hint">No plan assigned to this workspace.</p>}
          </div>
        </section>

        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title"><BookOpen size={14} /> Attendance mix</div></div>
          <div className="okas-card-body">
            {d.attendance.length === 0 && <p className="okas-hint">No attendance marked yet.</p>}
            {d.attendance.map((r) => (
              <div className="okas-rowline" key={r.status}>
                <span className="okas-rowline-k">{r.status}</span>
                <span className="okas-rowline-v">{r.n}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      </>)}

      {tab === "support" && (
      <section className="okas-card" style={{ marginTop: 12 }}>
        <div className="okas-card-head"><div className="okas-card-title">Support queue</div><span className="okas-card-sub">{tickets.data?.tickets.length ?? 0} tickets</span></div>
        {tickets.isLoading && <Loading rows={2} />}
        {tickets.isError && <ErrorNote onRetry={() => tickets.refetch()}>Support load hoyni.</ErrorNote>}
        {tickets.data && tickets.data.tickets.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>Kono ticket nei.</p>}
        {tickets.data && tickets.data.tickets.length > 0 && (
          <div className="okas-table">
            <div className="okas-table-head" data-cols="ticket"><span>Subject</span><span>Category</span><span>Priority</span><span>Status</span><span /></div>
            {tickets.data.tickets.map((t) => (
              <div className="okas-table-row" data-cols="ticket" key={t.id}>
                <span><b>{t.subject}</b><em className="okas-hint" style={{ display: "block" }}>{t.body.slice(0, 90)}</em></span>
                <span>{t.category}</span>
                <span>{t.priority}</span>
                <span><Pill tone={t.status === "closed" ? "muted" : t.status === "pending" ? "warn" : "info"}>{t.status}</Pill></span>
                <span>
                  {t.status !== "closed"
                    ? <button type="button" className="okas-btn" data-size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: t.id, action: "close" })}>Close</button>
                    : <button type="button" className="okas-btn" data-size="sm" data-variant="ghost" disabled={decide.isPending} onClick={() => decide.mutate({ id: t.id, action: "reopen" })}>Reopen</button>}
                </span>
              </div>
            ))}
          </div>
        )}
        {decide.isError && <p role="alert" className="okas-err" style={{ padding: 12 }}>{(decide.error as Error).message}</p>}
        {!role && <p className="okas-hint" style={{ padding: 12 }}>Role not loaded.</p>}
      </section>
      )}
    </>
  );
}
