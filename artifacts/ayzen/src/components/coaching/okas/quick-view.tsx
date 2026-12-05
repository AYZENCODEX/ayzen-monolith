import { useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, CalendarClock, GraduationCap, Phone, TrendingUp, UserRound, Wallet, X } from "lucide-react";
import { Av, Loading, Pill } from "@/components/coaching/okas/ui";
import { useQuickView } from "@/lib/okas-api";

const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-US")}`;

/**
 * Compact quick-view for one student, opened from a roster row.
 *
 * Three tabs, one screen each: profile (identity + batch), pulse (absence,
 * money, marks) and guardian. It is deliberately read-only; "Full details"
 * hands over to the 360 page which owns the heatmap and histories.
 */
export function StudentQuickView({ id, onClose }: { id: number; onClose: () => void }) {
  const [tab, setTab] = useState<"profile" | "pulse" | "guardian">("profile");
  const { data, isLoading, isError, refetch } = useQuickView(id);

  return (
    <div className="okas-qv" role="dialog" aria-modal="true" aria-label="Student quick view">
      <button type="button" className="okas-qv-scrim" aria-label="Close" onClick={onClose} />
      <aside className="okas-qv-panel">
        <div className="okas-qv-head">
          <span className="okas-qv-grab" aria-hidden />
          <span className="okas-qv-eyebrow">Quick view</span>
          <button type="button" className="okas-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>

        {isLoading && <Loading rows={3} />}
        {isError && (
          <p role="alert" className="okas-err">
            Load hoyni. <button className="okas-btn" data-size="sm" onClick={() => refetch()}>Retry</button>
          </p>
        )}

        {data && (
          <>
            <div className="okas-qv-id">
              <Av name={data.student.name} id={data.student.id} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="okas-qv-name">{data.student.name}</div>
                <div className="okas-qv-meta">
                  {[data.student.studentCode, data.student.classLevel, data.student.institution].filter(Boolean).join(" · ") || "No code on file"}
                </div>
              </div>
              <Pill tone={data.student.status === "active" ? "good" : "muted"}>{data.student.status}</Pill>
            </div>

            <div className="okas-qv-tabs" role="tablist">
              {([["profile", "Profile"], ["pulse", "Pulse"], ["guardian", "Guardian"]] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} data-active={tab === key} onClick={() => setTab(key)}>
                  {label}
                </button>
              ))}
            </div>

            <div className="okas-qv-body">
              {tab === "profile" && (
                <>
                  <Row icon={<Phone size={13} />} k="Phone" v={data.student.phone ?? "not set"} />
                  <Row icon={<UserRound size={13} />} k="Status" v={data.student.status} />
                  <Row
                    icon={<GraduationCap size={13} />}
                    k="Batches"
                    v={data.batches.length ? data.batches.map((b) => b.name).join(", ") : "not enrolled"}
                  />
                  <div className="okas-qv-note">
                    Guardian ar payment details "Pulse" tab-e. Full history 360 page-e.
                  </div>
                </>
              )}

              {tab === "pulse" && (
                <>
                  <div className="okas-qv-stats">
                    <Stat
                      label="Absence"
                      value={`${data.attendance.absenceRate}%`}
                      hint={`${data.attendance.absent} of ${data.attendance.expected} classes`}
                      tone={data.attendance.absenceRate >= 25 ? "danger" : data.attendance.absenceRate >= 12 ? "warn" : "good"}
                      icon={<CalendarClock size={13} />}
                    />
                    <Stat
                      label={data.payments.dueBdt > 0 ? "Due" : "Payments"}
                      value={data.payments.dueBdt > 0 ? taka(data.payments.dueBdt) : "Clear"}
                      hint={data.payments.nextDueDate ? `next ${data.payments.nextDueDate}` : data.payments.status}
                      tone={data.payments.dueBdt > 0 ? "danger" : "good"}
                      icon={<Wallet size={13} />}
                    />
                    <Stat
                      label="Test avg"
                      value={data.tests.count ? `${data.tests.averagePct}%` : "no tests"}
                      hint={`${data.tests.count} recorded`}
                      tone={data.tests.averagePct >= 70 ? "good" : data.tests.averagePct >= 45 ? "warn" : "danger"}
                      icon={<TrendingUp size={13} />}
                    />
                  </div>
                  {data.attendance.records === 0 && (
                    <div className="okas-qv-note">Ekhono kono attendance record nei. Default present dhora hoy, tai absence rate 0%.</div>
                  )}
                </>
              )}

              {tab === "guardian" && (
                data.guardian ? (
                  <>
                    <Row icon={<UserRound size={13} />} k="Name" v={data.guardian.name} />
                    <Row icon={<UserRound size={13} />} k="Relation" v={data.guardian.relation ?? "not set"} />
                    <Row icon={<Phone size={13} />} k="Phone" v={data.guardian.phone} />
                    <a className="okas-btn" data-size="sm" href={`tel:${data.guardian.phone}`} style={{ marginTop: 10 }}>Call guardian</a>
                  </>
                ) : (
                  <div className="okas-qv-note"><AlertTriangle size={13} /> Guardian add kora hoyni.</div>
                )
              )}
            </div>

            <div className="okas-qv-foot">
              <Link href={`/coaching/students/360/${data.student.id}`} className="okas-btn" data-variant="primary" data-block="true">
                Full details
              </Link>
              <Link href={`/coaching/students/edit/${data.student.id}`} className="okas-btn" data-block="true">Edit student</Link>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

function Row({ icon, k, v }: { icon: React.ReactNode; k: string; v: string }) {
  return (
    <div className="okas-rowline">
      <span className="okas-rowline-k" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{icon}{k}</span>
      <span className="okas-rowline-v" style={{ textAlign: "right" }}>{v}</span>
    </div>
  );
}

function Stat({ label, value, hint, tone, icon }: { label: string; value: string; hint: string; tone: "good" | "warn" | "danger"; icon: React.ReactNode }) {
  return (
    <div className="okas-qv-stat" data-tone={tone}>
      <div className="okas-qv-stat-k">{icon}{label}</div>
      <div className="okas-qv-stat-v">{value}</div>
      <div className="okas-qv-stat-h">{hint}</div>
    </div>
  );
}
