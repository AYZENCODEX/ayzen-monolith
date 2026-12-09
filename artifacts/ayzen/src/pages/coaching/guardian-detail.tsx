import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowUpRight, MessageCircle, Phone, Search, X } from "lucide-react";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { waHref } from "@/lib/coaching-wa";
import { useGuardianDetail } from "@/lib/okas-api";

const bdt = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
const REL: Record<string, string> = { father: "Father", mother: "Mother", other: "Guardian" };
const METHOD: Record<string, string> = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket", cash: "Cash", bank: "Bank" };

/**
 * One guardian's page: every child linked to this phone, what each still owes, how they are
 * attending, and the last few payments collected against those children.
 */
export default function GuardianDetail({ phone }: { phone: string }) {
  const { data, isLoading, isError, refetch } = useGuardianDetail(phone);
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = data?.students ?? [];
    if (!term) return list;
    return list.filter((s) => [s.fullName, s.nickname ?? "", ...s.batches.map((b) => b.name)].join(" ").toLowerCase().includes(term));
  }, [data, q]);

  if (isLoading) return <Loading rows={4} />;
  if (isError || !data) return <ErrorNote onRetry={() => refetch()}>Could not load this guardian.</ErrorNote>;

  const g = data.guardian;
  const name = g.name?.trim() || REL[g.relation] || "Guardian";
  const roll = data.totals;

  return (
    <>
      <PageHead
        eyebrow={<Link href="/coaching/guardians"><ArrowLeft size={12} /> Guardians</Link>}
        title={name}
        sub={`${REL[g.relation] ?? g.relation} · ${g.phone} · ${roll.students} ${roll.students === 1 ? "student" : "students"}`}
        actions={
          <div className="okas-inline">
            <a className="okas-btn" data-size="sm" href={`tel:${g.phone}`}><Phone size={13} /> Call</a>
            <a className="okas-btn" data-size="sm" href={waHref(g.phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={13} /> WhatsApp</a>
            <Pill tone={g.whatsappOptIn ? "good" : "muted"} dot>{g.whatsappOptIn ? "WhatsApp on" : "No WhatsApp"}</Pill>
          </div>
        }
      />

      <div className="okas-qt-grid okas-360-kpis">
        <section className="okas-qt"><div className="okas-qt-k">Children</div><div className="okas-qt-v">{roll.students}</div><div className="okas-qt-h">linked to this phone</div></section>
        <section className="okas-qt" data-tone={roll.dueBdt > 0 ? "danger" : "good"}><div className="okas-qt-k">Fees due</div><div className="okas-qt-v">{bdt(roll.dueBdt)}</div><div className="okas-qt-h">across {roll.dueStudents} {roll.dueStudents === 1 ? "child" : "children"}</div></section>
        <section className="okas-qt"><div className="okas-qt-k">Avg absence</div><div className="okas-qt-v">{roll.avgAbsencePct}%</div><div className="okas-qt-h">this term</div></section>
        <section className="okas-qt" data-tone={roll.avgTestPct == null ? "muted" : "good"}><div className="okas-qt-k">Avg test</div><div className="okas-qt-v">{roll.avgTestPct == null ? "—" : `${roll.avgTestPct}%`}</div><div className="okas-qt-h">{roll.avgTestPct == null ? "no marks entered" : "across marked tests"}</div></section>
      </div>

      <div className="okas-toolbar" style={{ margin: "12px 0" }}>
        <form className="okas-search" role="search" style={{ flex: 1, minWidth: 200 }} onSubmit={(e) => e.preventDefault()}>
          <Search size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this guardian's children" aria-label="Search children" />
          {q && <button type="button" className="okas-icon-btn" aria-label="Clear" onClick={() => setQ("")}><X size={14} /></button>}
        </form>
      </div>

      <div className="okas-card" data-flush="true">
        <div className="okas-card-head">
          <div className="okas-card-title">Children</div>
          <span className="okas-card-sub">{rows.length} shown</span>
        </div>
        {rows.length === 0 ? (
          <Empty title={q ? `No child matches “${q}”` : "No children linked"}>This phone has no students on file.</Empty>
        ) : (
          <>
            <div className="okas-slist-head" aria-hidden="true">
              <span>Student</span><span>Batches</span><span>Attendance</span><span>Fees</span><span />
            </div>
            {rows.map((s) => (
              <div className="okas-slist-row" key={s.studentId}>
                <Link href={`/coaching/students/360/${s.studentId}`} className="okas-person">
                  <Av name={s.fullName} id={s.studentId} size="sm" />
                  <span>
                    <span className="okas-name">{s.fullName}</span>
                    <span className="okas-meta">{REL[s.relation] ?? s.relation}{s.nickname ? ` · ${s.nickname}` : ""}{s.schoolCollege ? ` · ${s.schoolCollege}` : ""}</span>
                  </span>
                </Link>
                <div className="okas-chips" data-label="Batches">
                  {s.batches.length === 0 ? <Pill>no batch</Pill> : s.batches.map((b) => <Pill key={b.id} tone="info">{b.name}</Pill>)}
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

      <section className="okas-card" style={{ marginTop: 12 }}>
        <div className="okas-card-head">
          <div className="okas-card-title">Recent payments</div>
          <span className="okas-card-sub">{data.payments.length === 0 ? "nothing collected yet" : `last ${data.payments.length}`}</span>
        </div>
        {data.payments.length === 0 ? (
          <div className="okas-hint" style={{ padding: "4px 2px" }}>No payment has been claimed against these children.</div>
        ) : (
          <div className="okas-list">
            {data.payments.map((p) => (
              <div className="okas-listrow" key={p.id}>
                <div style={{ minWidth: 0 }}>
                  <b>{bdt(p.amount)}</b>
                  <div className="okas-meta">{METHOD[p.method] ?? p.method} · {p.period} · {p.verifiedAt ? "verified" : p.status}</div>
                </div>
                <span className="okas-listrow-r">
                  <Pill tone={p.verifiedAt ? "good" : "warn"}>{p.verifiedAt ? "Verified" : p.status}</Pill>
                  <Link className="okas-btn" data-size="sm" href={`/coaching/students/360/${p.studentId}`}>Student</Link>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
