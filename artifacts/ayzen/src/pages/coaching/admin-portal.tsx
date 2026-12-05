import { useState } from "react";
import { Link } from "wouter";
import { Banknote, BookOpen, Inbox, LifeBuoy, Users, Wallet } from "lucide-react";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { useAdminOverview, useSupportTickets, useUpdateSupportTicket } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const countOf = (rows: { status: string; n: number }[] | undefined, statuses: string[]) =>
  (rows ?? []).filter((r) => statuses.includes(r.status)).reduce((n, r) => n + r.n, 0);

/**
 * Owner/teacher admin portal: the money and queue view that is not any single batch.
 * Revenue is invoice-sum only. Costs have no table yet, so the page says so rather
 * than inventing a net number.
 */
export default function AdminPortal() {
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const overview = useAdminOverview();
  const tickets = useSupportTickets();
  const decide = useUpdateSupportTicket();
  const [range, setRange] = useState<"30" | "90">("30");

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
          <div className="okas-card-head"><div className="okas-card-title">Plan &amp; capacity</div><Link href="/coaching/plans" className="okas-btn" data-size="sm">Manage</Link></div>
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
    </>
  );
}
