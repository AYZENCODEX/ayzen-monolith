import { useState } from "react";
import { Link } from "wouter";
import { CalendarClock, GraduationCap, Phone, Repeat, ShieldCheck, TrendingUp, UserRound, Wallet } from "lucide-react";
import { can } from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { Av, Loading, Pill } from "@/components/coaching/okas/ui";
import { MigrateSheet, Sheet } from "@/components/coaching/okas/sheets";
import { useQuickView } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;
type Tone = "good" | "warn" | "danger" | "muted";

/**
 * Minimised student quick view. Everything is a tile on one screen:
 * student info, absence rate, payment (due / completed), test performance %, guardian info.
 * "Full details" opens the 360 page.
 */
export function StudentQuickView({ id, onClose, fromBatchId = null }: { id: number; onClose: () => void; fromBatchId?: number | null }) {
  const { data, isLoading, isError, refetch } = useQuickView(id);
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const canMigrate = !!role && can(role, "students.migrate");
  const [move, setMove] = useState(false);

  if (move) return <MigrateSheet studentIds={[id]} fromBatchId={fromBatchId} onClose={() => setMove(false)} onDone={onClose} />;

  const m = data?.metrics;
  const abs = m?.absenceRatePct ?? 0;
  const absTone: Tone = abs >= 25 ? "danger" : abs >= 12 ? "warn" : "good";
  const test = m?.testPerformancePct ?? null;
  const testTone: Tone = test == null ? "muted" : test >= 70 ? "good" : test >= 45 ? "warn" : "danger";
  const pay = data?.payment;

  return (
    <Sheet title="Quick view" onClose={onClose}>
      {isLoading && <Loading rows={3} />}
      {isError && <p role="alert" className="okas-err">Could not load. <button type="button" className="okas-btn" data-size="sm" onClick={() => refetch()}>Retry</button></p>}

      {data && m && pay && (
        <div className="okas-qt-grid">
          <section className="okas-qt" data-wide="true">
            <div className="okas-qt-k"><UserRound size={12} /> Student</div>
            <div className="okas-qt-who">
              <Av name={data.student.fullName} id={data.student.id} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="okas-qt-name">{data.student.fullName}</div>
                <div className="okas-qt-h">{[data.student.nickname && `“${data.student.nickname}”`, data.student.schoolCollege, data.student.curriculum].filter(Boolean).join(" · ") || "No school on file"}</div>
              </div>
            </div>
            <div className="okas-qt-pills">
              {data.batches.filter((b) => b.status === "active").map((b) => <Pill key={b.batchId} tone="info">{b.batchName}</Pill>)}
              {data.batches.every((b) => b.status !== "active") && <Pill tone="muted">Not enrolled</Pill>}
            </div>
          </section>

          <section className="okas-qt" data-tone={absTone}>
            <div className="okas-qt-k"><CalendarClock size={12} /> Absence</div>
            <div className="okas-qt-v">{m.sessions ? `${abs}%` : "—"}</div>
            <div className="okas-qt-h">{m.sessions ? `${m.absent} absent of ${m.sessions} classes` : "No classes recorded"}</div>
          </section>

          <section className="okas-qt" data-tone={pay.state === "due" ? "danger" : pay.state === "paid" ? "good" : "muted"}>
            <div className="okas-qt-k"><Wallet size={12} /> Payment</div>
            <div className="okas-qt-v">{pay.state === "due" ? taka(pay.dueBdt) : pay.state === "paid" ? "Completed" : "No invoice"}</div>
            <div className="okas-qt-h">{pay.state === "due" ? "still due" : pay.state === "paid" ? `${taka(pay.paidBdt)} paid` : "nothing billed yet"}</div>
          </section>

          <section className="okas-qt" data-tone={testTone} data-wide="true">
            <div className="okas-qt-k"><TrendingUp size={12} /> Test performance</div>
            <div className="okas-qt-v">{test == null ? "—" : `${test}%`}</div>
            <div className="okas-qt-h">{m.testsCounted ? `average over ${m.testsCounted} test${m.testsCounted === 1 ? "" : "s"}` : "No test marks yet"}</div>
            {test != null && <div className="okas-qt-bar"><i style={{ width: `${Math.min(100, test)}%` }} /></div>}
          </section>

          <section className="okas-qt" data-wide="true">
            <div className="okas-qt-k"><ShieldCheck size={12} /> Guardian</div>
            {data.guardians.length === 0 && <div className="okas-qt-h">No guardian added.</div>}
            {data.guardians.map((g) => (
              <div key={g.id} className="okas-qt-g">
                <div style={{ minWidth: 0 }}>
                  <b>{g.name}</b>
                  <em>{[g.relation, g.phone].filter(Boolean).join(" · ")}</em>
                </div>
                <a className="okas-btn" data-size="sm" href={`tel:${g.phone}`} aria-label={`Call ${g.name}`}><Phone size={13} /> Call</a>
              </div>
            ))}
          </section>
        </div>
      )}

      {data && (
        <div className="okas-qv-foot">
          <Link href={`/coaching/students/360/${id}`} className="okas-btn" data-variant="primary" data-block="true"><GraduationCap size={14} /> Full details</Link>
          {canMigrate && <button type="button" className="okas-btn" data-block="true" onClick={() => setMove(true)}><Repeat size={14} /> Move batch</button>}
        </div>
      )}
    </Sheet>
  );
}
