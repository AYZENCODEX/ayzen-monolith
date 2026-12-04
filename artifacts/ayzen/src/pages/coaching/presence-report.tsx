import { useEffect, useState } from "react";
import { Link } from "wouter";
import { REPORT_LIMITS, addDays, daysBetween, resolveRange } from "@ayzen/coaching-core";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import { usePresenceReport, type PresenceReport, type ReportStudent } from "@/lib/coaching-presence-report-api";
import { Empty, ErrorNote, Loading, PageHead, Pill, Stat, StatRow } from "@/components/coaching/okas/ui";
import { Select, Text } from "@/components/coaching/okas/form";

type Tab = "days" | "attention" | "students";
const PRESETS = [7, 30, 90] as const;

function StudentLink({ s }: { s: { studentId: number; fullName: string; nickname?: string | null } }) {
  return (
    <Link href={`/coaching/students/view/${s.studentId}`} className="okas-link">
      {s.fullName}
      {s.nickname && <span className="okas-hint"> ({s.nickname})</span>}
    </Link>
  );
}

function reasons(s: ReportStudent): string[] {
  const out: string[] = [];
  if (s.flags.repeatAbsent) out.push(`Absent ${s.absent} times`);
  if (s.flags.repeatLate) out.push(`Late ${s.late} times${s.avgMinutesLate ? ` (about ${s.avgMinutesLate} min each)` : ""}`);
  if (s.flags.lowAttendance) out.push(`Attended ${s.attendancePct}% of ${s.marked} classes`);
  return out;
}

function AttendanceBar({ pct }: { pct: number | null }) {
  if (pct === null) return <span className="okas-hint">No marks</span>;
  const tone = pct >= 90 ? "good" : pct >= REPORT_LIMITS.lowAttendancePct ? "warn" : "danger";
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span
        className="okas-track"
        data-tone={tone}
        style={{ width: 76 }}
        role="progressbar"
        aria-label="Attendance"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <i style={{ width: `${pct}%` }} />
      </span>
      <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{pct}%</span>
    </span>
  );
}

function DaysPanel({ r }: { r: PresenceReport }) {
  if (r.summary.classesTaken === 0) {
    return (
      <Empty title="No attendance in this period" action={<Link href="/coaching/presence" className="okas-btn">Take attendance</Link>}>
        Nothing was marked between {fmtDate(r.from)} and {fmtDate(r.to)}.
      </Empty>
    );
  }
  if (r.days.length === 0) {
    return <Empty title="Clean sheet">Nobody was absent or late in this period.</Empty>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {r.days.map((d) => (
        <div key={`${d.date}-${d.batchId}`} className="okas-card" style={{ padding: "12px 14px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>{fmtDate(d.date)}</span>
            <span className="okas-hint">{d.batchName}</span>
          </div>
          {d.absent.length > 0 && (
            <p style={{ margin: "0 0 6px", fontSize: 13 }}>
              <Pill tone="danger">{d.absent.length} absent</Pill>{" "}
              {d.absent.map((s, i) => (
                <span key={s.studentId}>{i > 0 && ", "}<StudentLink s={s} /></span>
              ))}
            </p>
          )}
          {d.late.length > 0 && (
            <p style={{ margin: 0, fontSize: 13 }}>
              <Pill tone="warn">{d.late.length} late</Pill>{" "}
              {d.late.map((s, i) => (
                <span key={s.studentId}>
                  {i > 0 && ", "}
                  <StudentLink s={s} />
                  {s.minutesLate ? <span className="okas-hint"> {s.minutesLate} min</span> : null}
                </span>
              ))}
            </p>
          )}
        </div>
      ))}
      {r.truncated.days && <p className="okas-hint">Older days are not shown. Pick a shorter date range to see them.</p>}
    </div>
  );
}

function AttentionPanel({ r }: { r: PresenceReport }) {
  const flagged = r.students.filter((s) => s.flags.repeatLate || s.flags.repeatAbsent || s.flags.lowAttendance);
  if (flagged.length === 0) {
    return <Empty title="Everyone is on track">No one needs attention in this period.</Empty>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <p className="okas-hint">
        Shown when a student was late or absent {REPORT_LIMITS.repeatLateMin}+ times, or attended under {REPORT_LIMITS.lowAttendancePct}% of at least {REPORT_LIMITS.lowAttendanceMinClasses} marked classes.
      </p>
      <div className="okas-card" style={{ padding: 0 }}>
        {flagged.map((s, i) => (
          <div
            key={s.studentId}
            style={{
              padding: "11px 14px",
              borderTop: i === 0 ? 0 : "1px solid var(--ok-line)",
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}><StudentLink s={s} /></span>
              <AttendanceBar pct={s.attendancePct} />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {reasons(s).map((t) => <Pill key={t} tone="warn">{t}</Pill>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StudentsPanel({ r }: { r: PresenceReport }) {
  if (r.students.length === 0) return <Empty title="No marks">No attendance marks in this period.</Empty>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="okas-card" style={{ padding: 0 }}>
        {r.students.map((s, i) => (
          <div
            key={s.studentId}
            style={{
              padding: "11px 14px",
              borderTop: i === 0 ? 0 : "1px solid var(--ok-line)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 13 }}><StudentLink s={s} /></p>
              <p className="okas-hint" style={{ margin: "2px 0 0" }}>
                {s.present} present · {s.absent} absent · {s.late} late{s.avgMinutesLate ? ` (avg ${s.avgMinutesLate} min)` : ""}
              </p>
            </div>
            <AttendanceBar pct={s.attendancePct} />
          </div>
        ))}
      </div>
      {r.truncated.students && (
        <p className="okas-hint">Showing the first {REPORT_LIMITS.studentsMax} students. Filter by batch to see the rest.</p>
      )}
    </div>
  );
}

export default function PresenceReportPage() {
  const [batchId, setBatchId] = useState<number | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const [tab, setTab] = useState<Tab>("days");

  const [knownToday, setKnownToday] = useState<string | null>(null);
  const check = knownToday && (from || to) ? resolveRange({ from: from ?? undefined, to: to ?? undefined }, knownToday) : null;
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = usePresenceReport({ batchId, from, to }, !check || check.ok);
  const rangeError = check && !check.ok ? check.error : null;
  useEffect(() => { if (data?.today) setKnownToday(data.today); }, [data?.today]);

  const today = data?.today;
  const spanDays = data ? daysBetween(data.from, data.to) + 1 : null;
  const activePreset = data && data.to === data.today ? PRESETS.find((n) => n === spanDays) : undefined;

  function pickPreset(n: number) {
    if (!today) return;
    setCustom(false);
    setTo(null);
    setFrom(addDays(today, -(n - 1)));
  }

  const attention = data ? data.students.filter((s) => s.flags.repeatLate || s.flags.repeatAbsent || s.flags.lowAttendance).length : 0;
  const tabs: { key: Tab; label: string }[] = [
    { key: "days", label: "Absent & late" },
    { key: "attention", label: `Needs attention${data ? ` (${attention})` : ""}` },
    { key: "students", label: "All students" },
  ];

  return (
    <>
      <PageHead
        eyebrow="Attendance"
        title="Presence report"
        sub="Absences, late arrivals and the students who need a check-in."
        actions={
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 10 }}>
            <div style={{ width: 190 }}>
              <label htmlFor="rp-batch" className="okas-label">Batch</label>
              <Select id="rp-batch" value={String(batchId ?? "")} onChange={(v) => setBatchId(v ? Number(v) : null)}>
                <option value="">All batches</option>
                {(data?.batches ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}{b.archived ? " (archived)" : ""}</option>
                ))}
              </Select>
            </div>
            <div role="group" aria-label="Date range" className="okas-seg">
              {PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={!custom && activePreset === n}
                  onClick={() => pickPreset(n)}
                  data-active={!custom && activePreset === n}
                >
                  Last {n}d
                </button>
              ))}
              <button type="button" aria-pressed={custom} onClick={() => setCustom((c) => !c)} data-active={custom}>Custom</button>
            </div>
          </div>
        }
      />

      {custom && (
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 10, marginBottom: 12 }}>
          <div style={{ width: 170 }}>
            <label htmlFor="rp-from" className="okas-label">From</label>
            <Text id="rp-from" type="date" value={from ?? data?.from ?? ""} onChange={(v) => setFrom(v || null)} />
          </div>
          <div style={{ width: 170 }}>
            <label htmlFor="rp-to" className="okas-label">To</label>
            <Text id="rp-to" type="date" value={to ?? data?.to ?? ""} onChange={(v) => setTo(v || null)} />
          </div>
          <p className="okas-hint" style={{ margin: "0 0 8px" }}>Up to {REPORT_LIMITS.maxRangeDays} days.</p>
        </div>
      )}

      {rangeError && <p role="alert" className="okas-err" style={{ marginBottom: 10 }}>{rangeError}</p>}
      {isLoading && <Loading rows={3} />}
      {isError && !rangeError && (
        <ErrorNote onRetry={() => refetch()}>
          {(error as CoachingApiError | null)?.status === 400 ? (error as CoachingApiError).message : "Could not load the report."}
        </ErrorNote>
      )}

      {data && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, opacity: isPlaceholderData ? 0.6 : 1 }}>
          <p className="okas-hint" style={{ margin: 0 }}>
            {fmtDate(data.from)} to {fmtDate(data.to)} · {spanDays} {spanDays === 1 ? "day" : "days"}
          </p>
          <StatRow>
            <Stat label="Attendance" value={data.summary.attendancePct === null ? "—" : `${data.summary.attendancePct}%`} hint="Late counts as attended" />
            <Stat label="Classes with attendance" value={String(data.summary.classesTaken)} />
            <Stat label="Absent marks" value={String(data.summary.absent)} tone={data.summary.absent > 0 ? "danger" : undefined} />
            <Stat label="Late marks" value={String(data.summary.late)} tone={data.summary.late > 0 ? "warn" : undefined} />
          </StatRow>

          <div role="tablist" aria-label="Report sections" className="okas-seg">
            {tabs.map((t) => (
              <button key={t.key} role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`panel-${t.key}`}
                onClick={() => setTab(t.key)} data-active={tab === t.key}>{t.label}</button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "days" && <DaysPanel r={data} />}
            {tab === "attention" && <AttentionPanel r={data} />}
            {tab === "students" && <StudentsPanel r={data} />}
          </div>
        </div>
      )}
    </>
  );
}
