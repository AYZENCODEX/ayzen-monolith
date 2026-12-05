import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, CalendarDays, CreditCard, GraduationCap, Phone, TrendingUp } from "lucide-react";
import { Av, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { useStudent360 } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

const TABS = [
  ["overview", "Overview"],
  ["payments", "Payments"],
  ["tests", "Tests"],
  ["attendance", "Attendance"],
  ["guardian", "Guardian"],
] as const;

/** Full student page: money history, marks history, guardian, attendance heatmap. */
export default function Student360({ id }: { id: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("overview");
  const { data, isLoading, isError, refetch } = useStudent360(id);

  if (isLoading) return <Loading rows={5} />;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Student load kora jai nai.</ErrorNote>;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/students"><ArrowLeft size={12} /> Students</Link>}
        title={data.student.name}
        sub={[data.student.studentCode, data.student.classLevel, data.student.institution].filter(Boolean).join(" · ") || "No code on file"}
        actions={<><Link href={`/coaching/students/edit/${id}`} className="okas-btn">Edit</Link></>}
      />

      <div className="okas-kpis">
        <div className="okas-kpi" data-tone={data.attendance.absenceRate >= 20 ? "warn" : "good"}>
          <div className="okas-kpi-k"><CalendarDays size={13} /> Absence</div>
          <div className="okas-kpi-v">{data.attendance.absenceRate}%</div>
          <div className="okas-kpi-h">{data.attendance.absent} absent · {data.attendance.late} late · {data.attendance.expected} classes</div>
        </div>
        <div className="okas-kpi" data-tone={data.payments.outstandingBdt > 0 ? "warn" : "good"}>
          <div className="okas-kpi-k"><CreditCard size={13} /> Money</div>
          <div className="okas-kpi-v">{data.payments.outstandingBdt > 0 ? taka(data.payments.outstandingBdt) : "Clear"}</div>
          <div className="okas-kpi-h">{data.payments.outstandingBdt > 0 ? "outstanding" : "nothing due"}</div>
        </div>
        <div className="okas-kpi">
          <div className="okas-kpi-k"><GraduationCap size={13} /> Test average</div>
          <div className="okas-kpi-v">{data.tests.averagePct}%</div>
          <div className="okas-kpi-h">{data.tests.results.length} results recorded</div>
        </div>
      </div>

      <div className="okas-tabs" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} data-active={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="okas-cols">
          <section className="okas-card">
            <div className="okas-card-head"><div className="okas-card-title">Student</div><Pill tone={data.student.status === "active" ? "good" : "muted"}>{data.student.status}</Pill></div>
            <div className="okas-card-body">
              <Row k="Phone" v={data.student.phone ?? "not set"} />
              <Row k="Email" v={data.student.email ?? "not set"} />
              <Row k="Address" v={data.student.address ?? "not set"} />
              <Row k="Joined" v={data.student.joinedAt ?? "not set"} />
              <Row k="Batches" v={data.batches.length ? data.batches.map((b) => b.name).join(", ") : "not enrolled"} />
            </div>
          </section>
          <section className="okas-card">
            <div className="okas-card-head"><div className="okas-card-title">Attendance</div><Link href="#" onClick={(e) => { e.preventDefault(); setTab("attendance"); }} className="okas-btn" data-size="sm">Heatmap</Link></div>
            <div className="okas-card-body">
              <Row k="Present" v={`${data.attendance.present}`} />
              <Row k="Absent" v={`${data.attendance.absent}`} />
              <Row k="Late" v={`${data.attendance.late}`} />
              <Row k="Classes expected" v={`${data.attendance.expected}`} />
              <Row k="Absence rate" v={`${data.attendance.absenceRate}%`} />
            </div>
          </section>
        </div>
      )}

      {tab === "payments" && (
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">Invoices</div><span className="okas-card-sub">{taka(data.payments.outstandingBdt)} outstanding</span></div>
          <div className="okas-table">
            <div className="okas-table-head"><span>Month</span><span>Amount</span><span>Status</span><span>Due</span><span>Paid</span></div>
            {data.payments.invoices.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No invoice yet.</p>}
            {data.payments.invoices.map((i) => (
              <div className="okas-table-row" key={i.id}>
                <span>{i.month}</span>
                <span>{taka(i.amount)}</span>
                <span><Pill tone={i.status === "paid" ? "good" : i.status === "void" ? "muted" : "warn"}>{i.status}</Pill></span>
                <span>{i.dueAt ?? "—"}</span>
                <span>{i.paidAt ?? "—"}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "tests" && (
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">Tests</div><span className="okas-card-sub">{data.tests.averagePct}% average</span></div>
          <div className="okas-table">
            <div className="okas-table-head"><span>Test</span><span>Date</span><span>Marks</span><span>Percent</span></div>
            {data.tests.results.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No marks entered yet.</p>}
            {data.tests.results.map((r) => (
              <div className="okas-table-row" key={r.id}>
                <span>{r.title}</span>
                <span>{r.testDate ?? "—"}</span>
                <span>{r.marks ?? "—"}{r.total ? ` / ${r.total}` : ""}</span>
                <span>{r.pct == null ? "—" : `${r.pct}%`}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "attendance" && (
        <section className="okas-card">
          <div className="okas-card-head">
            <div className="okas-card-title"><TrendingUp size={14} /> Presence heatmap</div>
            <span className="okas-card-sub">{data.heatmap.from} → {data.heatmap.to}</span>
          </div>
          <div className="okas-card-body">
            <div className="okas-heatmap" role="img" aria-label={`Attendance from ${data.heatmap.from} to ${data.heatmap.to}`}>
              {data.heatmap.weeks.map((week, wi) => (
                <div className="okas-heatmap-col" key={wi}>
                  {week.map((day) => (
                    <span key={day.date} className="okas-heatmap-cell" data-status={day.status} title={`${day.date}: ${day.status}`} />
                  ))}
                </div>
              ))}
            </div>
            <div className="okas-heatmap-legend">
              <span><i data-status="present" />{data.heatmap.legend.present} present</span>
              <span><i data-status="late" />{data.heatmap.legend.late} late</span>
              <span><i data-status="absent" />{data.heatmap.legend.absent} absent</span>
              <span><i data-status="none" />no class</span>
            </div>
            <p className="okas-hint">Prottek cell ek din. Class na thakle cell khali; default present, sir shudhu absent mark kore.</p>
          </div>
        </section>
      )}

      {tab === "guardian" && (
        <section className="okas-card">
          <div className="okas-card-head"><div className="okas-card-title">Guardians</div></div>
          <div className="okas-card-body">
            {data.guardians.length === 0 && <p className="okas-hint">Kono guardian add kora hoyni.</p>}
            {data.guardians.map((g) => (
              <div key={g.id} className="okas-guardian">
                <Av name={g.name} id={g.id} size="sm" />
                <div style={{ minWidth: 0 }}>
                  <b>{g.name}</b>
                  <em>{g.relation ?? "guardian"} · {g.phone}</em>
                </div>
                <a className="okas-btn" data-size="sm" href={`tel:${g.phone}`}><Phone size={13} /> Call</a>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="okas-rowline"><span className="okas-rowline-k">{k}</span><span className="okas-rowline-v">{v}</span></div>;
}
