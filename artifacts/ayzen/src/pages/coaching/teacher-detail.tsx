import { Link } from "wouter";
import { ArrowUpRight, ArrowLeft, BookOpen, MessageCircle, Phone, Users } from "lucide-react";
import { useTeacherStudents, useTeachers } from "@/lib/okas-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { waHref } from "@/lib/coaching-wa";

const bdt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const initials = (s: string) => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");

/**
 * One teacher's page. The default tab is their students: every active student across the batches
 * they take, with the same fee, attendance and test numbers the batch roster shows. Info and Pay
 * stay where they were.
 */
export default function TeacherDetail({ id, tab }: { id: number; tab: "students" | "info" | "pay" }) {
  const { data: tData, isLoading: tLoading, isError: tError, refetch: tRefetch } = useTeachers();
  const { data, isLoading, isError, refetch } = useTeacherStudents(id);

  if (tLoading || isLoading) return <Loading rows={4} />;
  if (tError || !tData) return <ErrorNote onRetry={() => tRefetch()}>Could not load teachers.</ErrorNote>;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Could not load this teacher's students.</ErrorNote>;

  const t = tData.teachers.find((x) => x.id === id) ?? data.teacher;
  if (!t) return <Empty title="Teacher not found">They may have been removed.</Empty>;
  const share = tData.payroll > 0 ? Math.round((t.monthlyPay / tData.payroll) * 100) : 0;
  const roll = data.totals;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/teachers"><ArrowLeft size={12} /> Teachers</Link>}
        title={t.fullName}
        sub={[t.subjects || "No subjects listed", `${roll.batches} ${roll.batches === 1 ? "batch" : "batches"}`, `${roll.students} ${roll.students === 1 ? "student" : "students"}`].join(" · ")}
        actions={
          <div className="okas-inline">
            {t.phone && <a className="okas-btn" data-size="sm" href={`tel:${t.phone}`}><Phone size={13} /> Call</a>}
            {t.phone && <a className="okas-btn" data-size="sm" href={waHref(t.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} /> WhatsApp</a>}
            <Pill tone={t.status === "active" ? "good" : "muted"} dot>{t.status}</Pill>
          </div>
        }
      />

      {tab === "students" && (
        <>
          <div className="okas-qt-grid okas-360-kpis">
            <section className="okas-qt"><div className="okas-qt-k">Students</div><div className="okas-qt-v">{roll.students}</div><div className="okas-qt-h">across {roll.batches} {roll.batches === 1 ? "batch" : "batches"}</div></section>
            <section className="okas-qt" data-tone={roll.batches ? "good" : "warn"}><div className="okas-qt-k">Batches</div><div className="okas-qt-v">{roll.batches}</div><div className="okas-qt-h">{t.subjects || "no subject set"}</div></section>
            <section className="okas-qt" data-tone={roll.dueBdt > 0 ? "danger" : "good"}><div className="okas-qt-k">Fees due</div><div className="okas-qt-v">{bdt(roll.dueBdt)}</div><div className="okas-qt-h">{roll.dueStudents} {roll.dueStudents === 1 ? "student owes" : "students owe"}</div></section>
            <section className="okas-qt" data-tone={roll.atRisk > 0 ? "warn" : "good"}><div className="okas-qt-k">Needs a look</div><div className="okas-qt-v">{roll.atRisk}</div><div className="okas-qt-h">dues or 25%+ absences</div></section>
          </div>

          <section className="okas-card" style={{ marginTop: 12 }}>
            <div className="okas-card-head">
              <div className="okas-card-title"><BookOpen size={14} /> Batches taught</div>
              <span className="okas-card-sub">{roll.batches ? "tap a batch for its roster" : "not assigned yet"}</span>
            </div>
            {data.batches.length === 0 ? (
              <div className="okas-hint" style={{ padding: "4px 2px" }}>This teacher is not assigned to any batch, so no students follow them yet.</div>
            ) : (
              <div className="okas-chips" style={{ padding: "4px 2px" }}>
                {data.batches.map((b) => (
                  <Link key={b.id} href={`/coaching/batches/view/${b.id}`} className="okas-btn" data-size="sm">
                    {b.name} <span className="okas-dim">· {b.studentCount}/{b.capacity}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <div className="okas-card" data-flush="true" style={{ marginTop: 12 }}>
            <div className="okas-card-head">
              <div className="okas-card-title"><Users size={14} /> Students under {t.fullName}</div>
              <span className="okas-card-sub">{data.students.length} listed once each</span>
            </div>
            {data.students.length === 0 ? (
              <Empty title="No students yet">Enrol students into this teacher's batches and they show up here.</Empty>
            ) : (
              <>
                <div className="okas-slist-head" aria-hidden="true">
                  <span>Student</span><span>Batches</span><span>Attendance</span><span>Fees</span><span />
                </div>
                {data.students.map((s) => (
                  <div className="okas-slist-row" key={s.studentId}>
                    <Link href={`/coaching/students/360/${s.studentId}`} className="okas-person">
                      <Av name={s.fullName} id={s.studentId} size="sm" />
                      <span>
                        <span className="okas-name">{s.fullName}</span>
                        <span className="okas-meta">#{s.studentId}{s.nickname ? ` · ${s.nickname}` : ""}{s.schoolCollege ? ` · ${s.schoolCollege}` : ""}</span>
                      </span>
                    </Link>
                    <div className="okas-chips" data-label="Batches">
                      {s.batches.map((b) => <Pill key={b.id} tone="info">{b.name}</Pill>)}
                    </div>
                    <div data-label="Attendance">
                      <Pill tone={s.absenceRatePct >= 25 ? "danger" : s.absenceRatePct >= 10 ? "warn" : "good"}>{s.absenceRatePct}% absent</Pill>
                    </div>
                    <div data-label="Fees">
                      {s.dueBdt > 0 ? <Pill tone="danger" dot>{bdt(s.dueBdt)} due</Pill> : <Pill tone="good">Clear</Pill>}
                    </div>
                    <div className="okas-inline" style={{ justifyContent: "flex-end" }}>
                      <Link href={`/coaching/students/360/${s.studentId}`} className="okas-btn" data-size="sm">Open <ArrowUpRight size={12} /></Link>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>

          {data.students.length > 0 && (
            <p className="okas-hint" style={{ marginTop: 10 }}>
              Test average across these students: {roll.avgTestPct == null ? "no marks entered yet" : `${roll.avgTestPct}%`} · avg absence {roll.avgAbsencePct}%.
            </p>
          )}
        </>
      )}

      {tab === "info" && (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 10 }}>
          <Row k="Phone" v={t.phone} />
          <Row k="Email" v={t.email} />
          <Row k="Joined" v={t.joinedOn} />
          <Row k="Note" v={t.note} />
          <div>
            <div className="okas-hint" style={{ marginBottom: 6 }}>Batches</div>
            {(t.batches ?? []).length === 0 ? <span className="okas-hint">Not assigned to any batch.</span> : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {(t.batches ?? []).map((b) => <Link key={b.id} href={`/coaching/batches/view/${b.id}`} className="okas-btn" data-size="sm">{b.name}</Link>)}
              </div>
            )}
          </div>
          <Link href={`/coaching/teachers/${id}/students`} className="okas-btn" data-size="sm" style={{ justifySelf: "start" }}>
            <Users size={13} /> See {roll.students} students
          </Link>
        </div>
      )}

      {tab === "pay" && (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 10 }}>
          <Row k="Monthly pay" v={bdt(t.monthlyPay)} />
          <Row k="Share of payroll" v={`${share}% of ${bdt(tData.payroll)}`} />
          <Row k="Batches taught" v={String(roll.batches)} />
          <Row k="Pay per batch" v={roll.batches ? bdt(Math.round(t.monthlyPay / roll.batches)) : "—"} />
          <Row k="Students under them" v={String(roll.students)} />
        </div>
      )}
    </>
  );
}

function Row({ k, v }: { k: string; v: string | null }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
      <span className="okas-hint">{k}</span>
      <span>{v || "—"}</span>
    </div>
  );
}

void initials;
