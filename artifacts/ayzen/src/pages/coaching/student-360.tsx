import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, CalendarDays, CreditCard, GraduationCap, MessageCircle, Phone, Repeat } from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { MigrateSheet } from "@/components/coaching/okas/sheets";
import { useStudent360, type HeatCell, type Student360 as S360 } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const TABS = [["payments", "Payments"], ["progress", "Progress"], ["tests", "Tests"], ["guardian", "Guardian"], ["presence", "Presence"]] as const;
type Tab = (typeof TABS)[number][0];
const day = (d: string | null) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");

/** Full student page: payments + history, syllabus progress, test performance + history, guardians, presence heatmap. */
export default function Student360({ id }: { id: number }) {
  const [tab, setTab] = useState<Tab>("payments");
  const [moveFrom, setMoveFrom] = useState<number | null | undefined>(undefined);
  const { data, isLoading, isError, refetch } = useStudent360(id);
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canMigrate = !!role && can(role, "students.migrate");

  if (isLoading) return <Loading rows={5} />;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Could not load this student.</ErrorNote>;

  const active = data.batches.filter((b) => b.status === "active");
  const m = data.metrics;
  const abs = m.absenceRatePct ?? 0;
  const pay = data.payment;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/students"><ArrowLeft size={12} /> Students</Link>}
        title={data.student.fullName}
        sub={[data.student.nickname && `“${data.student.nickname}”`, data.student.schoolCollege, data.student.curriculum].filter(Boolean).join(" · ") || "No school on file"}
        actions={
          <>
            <Link href={`/coaching/students/edit/${id}`} className="okas-btn">Edit</Link>
            {canMigrate && active.length > 0 && (
              active.length === 1
                ? <button type="button" className="okas-btn" onClick={() => setMoveFrom(active[0].batchId)}><Repeat size={14} /> Move batch</button>
                : null
            )}
          </>
        }
      />
      {canMigrate && active.length > 1 && (
        <div className="okas-sc-batches">
          {active.map((b) => (
            <button key={b.batchId} type="button" className="okas-btn" data-size="sm" onClick={() => setMoveFrom(b.batchId)}><Repeat size={12} /> Move from {b.batchName}</button>
          ))}
        </div>
      )}

      <div className="okas-qt-grid okas-360-kpis">
        <section className="okas-qt" data-tone={abs >= 25 ? "danger" : abs >= 12 ? "warn" : "good"}>
          <div className="okas-qt-k"><CalendarDays size={12} /> Absence</div>
          <div className="okas-qt-v">{m.sessions ? `${abs}%` : "—"}</div>
          <div className="okas-qt-h">{m.absent} absent · {m.sessions} classes</div>
        </section>
        <section className="okas-qt" data-tone={pay.state === "due" ? "danger" : pay.state === "paid" ? "good" : "muted"}>
          <div className="okas-qt-k"><CreditCard size={12} /> Payment</div>
          <div className="okas-qt-v">{pay.state === "due" ? taka(pay.dueBdt) : pay.state === "paid" ? "Completed" : "—"}</div>
          <div className="okas-qt-h">{pay.state === "due" ? "due" : `${taka(pay.paidBdt)} paid`}</div>
        </section>
        <section className="okas-qt" data-tone={m.testPerformancePct == null ? "muted" : m.testPerformancePct >= 70 ? "good" : m.testPerformancePct >= 45 ? "warn" : "danger"}>
          <div className="okas-qt-k"><GraduationCap size={12} /> Tests</div>
          <div className="okas-qt-v">{m.testPerformancePct == null ? "—" : `${m.testPerformancePct}%`}</div>
          <div className="okas-qt-h">{data.tests.length} result{data.tests.length === 1 ? "" : "s"}</div>
        </section>
        <section className="okas-qt">
          <div className="okas-qt-k">Batches</div>
          <div className="okas-qt-v">{active.length}</div>
          <div className="okas-qt-h">{active.map((b) => b.batchName).join(", ") || "not enrolled"}</div>
        </section>
      </div>

      <div className="okas-tabs" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} data-active={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      <div key={tab} className="okas-pane">
        {tab === "payments" && <PaymentsTab d={data} />}
        {tab === "progress" && <ProgressTab d={data} />}
        {tab === "tests" && <TestsTab d={data} />}
        {tab === "guardian" && <GuardianTab d={data} />}
        {tab === "presence" && <PresenceTab d={data} />}
      </div>

      {moveFrom !== undefined && <MigrateSheet studentIds={[id]} fromBatchId={moveFrom} onClose={() => setMoveFrom(undefined)} onDone={() => void refetch()} />}
    </>
  );
}

function invoiceTone(status: string, dueAt: string | null): { tone: "good" | "warn" | "danger" | "muted"; label: string } {
  if (status === "paid") return { tone: "good", label: "Paid" };
  if (status === "void") return { tone: "muted", label: "Void" };
  if (dueAt && new Date(dueAt) < new Date()) return { tone: "danger", label: "Overdue" };
  return { tone: "warn", label: status === "claimed" ? "Awaiting check" : status === "rejected" ? "Rejected" : "Due" };
}

function PaymentsTab({ d }: { d: S360 }) {
  return (
    <div className="okas-stack">
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">Payment info</div><span className="okas-card-sub">{taka(d.payment.dueBdt)} due · {taka(d.payment.paidBdt)} paid</span></div>
        <div className="okas-list">
          {d.invoices.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No invoice yet.</p>}
          {d.invoices.map((i) => {
            const t = invoiceTone(i.status, i.dueAt);
            return (
              <div className="okas-listrow" key={i.id}>
                <div style={{ minWidth: 0 }}><b>{i.period}</b><em>{i.dueAt ? `due ${day(i.dueAt)}` : "no due date"}{i.paidAt ? ` · paid ${day(i.paidAt)}` : ""}</em></div>
                <span className="okas-listrow-r"><b>{taka(i.amount)}</b><Pill tone={t.tone}>{t.label}</Pill></span>
              </div>
            );
          })}
        </div>
      </section>
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">Payment history</div></div>
        <div className="okas-list">
          {d.payments.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No payment recorded yet.</p>}
          {d.payments.map((p) => (
            <div className="okas-listrow" key={p.id}>
              <div style={{ minWidth: 0 }}><b>{p.period} · {p.method}</b><em>{day(p.verifiedAt ?? p.createdAt)}</em></div>
              <span className="okas-listrow-r"><b>{taka(p.amount)}</b><Pill tone={p.status === "verified" ? "good" : p.status === "rejected" ? "danger" : "warn"}>{p.status}</Pill></span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function ProgressTab({ d }: { d: S360 }) {
  if (d.progress.length === 0) return <section className="okas-card"><p className="okas-hint" style={{ padding: 14 }}>Not enrolled in a batch, so there is no syllabus progress.</p></section>;
  return (
    <div className="okas-stack">
      {d.progress.map((b) => {
        const pct = b.topicsTotal ? Math.round((b.topicsDone / b.topicsTotal) * 100) : 0;
        return (
          <section className="okas-card" key={b.batchId}>
            <div className="okas-card-head"><div className="okas-card-title">{b.batchName}</div><span className="okas-card-sub">{b.topicsDone}/{b.topicsTotal} topics covered</span></div>
            <div className="okas-card-body">
              <div className="okas-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
              {b.topics.length === 0 && <p className="okas-hint">No syllabus topics added for this batch yet.</p>}
              {b.topics.map((t) => (
                <div className="okas-listrow" key={t.id}>
                  <div style={{ minWidth: 0 }}><b>{t.title}</b></div>
                  <span className="okas-listrow-r">
                    {t.masteryPct != null && <Pill tone={t.masteryPct >= 70 ? "good" : t.masteryPct >= 45 ? "warn" : "danger"}>{t.masteryPct}% mastery</Pill>}
                    <Pill tone={t.status === "completed" ? "good" : "muted"}>{t.status === "completed" ? "Covered" : "Planned"}</Pill>
                  </span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function TestsTab({ d }: { d: S360 }) {
  const rows = useMemo(() => d.tests
    .map((t) => {
      const marks = t.marks == null ? null : Number(t.marks);
      const pct = marks != null && t.maxMarks ? Math.round((marks / t.maxMarks) * 100) : null;
      return { ...t, marks, pct };
    })
    .sort((a, b) => String(b.testDate ?? b.recordedAt).localeCompare(String(a.testDate ?? a.recordedAt))), [d.tests]);
  return (
    <section className="okas-card">
      <div className="okas-card-head"><div className="okas-card-title">Test performance</div><span className="okas-card-sub">{d.metrics.testPerformancePct == null ? "no average yet" : `${d.metrics.testPerformancePct}% average`}</span></div>
      <div className="okas-list">
        {rows.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No marks entered yet.</p>}
        {rows.map((r) => (
          <div className="okas-listrow" key={r.id} data-block="true">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <div style={{ minWidth: 0 }}><b>{r.title ?? "Test"}</b><em>{day(r.testDate)}</em></div>
              <span className="okas-listrow-r"><b>{r.marks ?? "—"}{r.maxMarks ? ` / ${r.maxMarks}` : ""}</b>{r.pct != null && <Pill tone={r.pct >= 70 ? "good" : r.pct >= 45 ? "warn" : "danger"}>{r.pct}%</Pill>}</span>
            </div>
            {r.pct != null && <div className="okas-bar"><i style={{ width: `${Math.min(100, r.pct)}%` }} /></div>}
          </div>
        ))}
      </div>
    </section>
  );
}

function GuardianTab({ d }: { d: S360 }) {
  const st = d.student;
  return (
    <div className="okas-stack">
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">Guardians</div></div>
        <div className="okas-list">
          {d.guardians.length === 0 && <p className="okas-hint" style={{ padding: 14 }}>No guardian added.</p>}
          {d.guardians.map((g) => (
            <div className="okas-listrow" key={g.id}>
              <div style={{ minWidth: 0 }}><b>{g.name}</b><em>{[g.relation, g.phone].filter(Boolean).join(" · ")}</em></div>
              <span className="okas-listrow-r">
                <a className="okas-btn" data-size="sm" href={`tel:${g.phone}`}><Phone size={13} /> Call</a>
                {g.whatsappOptIn && <a className="okas-btn" data-size="sm" href={`https://wa.me/${g.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} /></a>}
              </span>
            </div>
          ))}
        </div>
      </section>
      <section className="okas-card">
        <div className="okas-card-head"><div className="okas-card-title">Family and address</div></div>
        <div className="okas-card-body">
          {[["Father", st.fatherName], ["Mother", st.motherName], ["Address", st.address], ["Residential", st.residentialAddress]].map(([k, v]) => (
            <div className="okas-rowline" key={k as string}><span className="okas-rowline-k">{k}</span><span className="okas-rowline-v">{v || "not set"}</span></div>
          ))}
        </div>
      </section>
    </div>
  );
}

function PresenceTab({ d }: { d: S360 }) {
  const cells = d.attendance.cells;
  const grid = useMemo<(HeatCell | null)[]>(() => {
    if (!cells.length) return [];
    const lead = new Date(`${cells[0].date}T00:00:00Z`).getUTCDay();
    return [...Array<null>(lead).fill(null), ...cells];
  }, [cells]);
  const count = (s: HeatCell["status"]) => cells.filter((c) => c.status === s).length;
  return (
    <section className="okas-card">
      <div className="okas-card-head"><div className="okas-card-title">Presence history</div><span className="okas-card-sub">{d.attendance.startIso ?? "—"} → {d.attendance.endIso ?? "—"}</span></div>
      <div className="okas-card-body">
        <div className="okas-hm" role="img" aria-label="Attendance heatmap, one square per day">
          {grid.map((c, i) => <span key={i} className="okas-hm-cell" data-status={c?.status ?? "pad"} title={c ? `${c.date}: ${c.status}` : undefined} />)}
        </div>
        <div className="okas-hm-legend">
          <span><i data-status="present" />{count("present")} present</span>
          <span><i data-status="late" />{count("late")} late</span>
          <span><i data-status="absent" />{count("absent")} absent</span>
          <span><i data-status="none" />no class</span>
        </div>
        <p className="okas-hint">One square per day, oldest on the left. Students count as present unless marked absent.</p>
      </div>
    </section>
  );
}
