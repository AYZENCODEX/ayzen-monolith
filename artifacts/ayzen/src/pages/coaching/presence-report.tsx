import { useEffect, useState } from "react";
import { Link } from "wouter";
import { REPORT_LIMITS, addDays, daysBetween, resolveRange } from "@ayzen/coaching-core";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import { usePresenceReport, type PresenceReport, type ReportStudent } from "@/lib/coaching-presence-report-api";

type Tab = "days" | "attention" | "students";
const PRESETS = [7, 30, 90] as const;

function StudentLink({ s }: { s: { studentId: number; fullName: string; nickname?: string | null } }) {
  return (
    <Link href={`/coaching/students/view/${s.studentId}`} className="underline-offset-2 hover:underline">
      {s.fullName}{s.nickname && <span className="text-muted-foreground"> ({s.nickname})</span>}
    </Link>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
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
  if (pct === null) return <span className="text-xs text-muted-foreground">No marks</span>;
  const tone = pct >= 90 ? "bg-emerald-500" : pct >= REPORT_LIMITS.lowAttendancePct ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 rounded-full bg-muted" role="progressbar" aria-label="Attendance" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-9 text-sm tabular-nums">{pct}%</span>
    </div>
  );
}

function DaysPanel({ r }: { r: PresenceReport }) {
  if (r.summary.classesTaken === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No attendance was taken in this period. <Link href="/coaching/presence" className="underline">Take attendance</Link></p>;
  }
  if (r.days.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Nobody was absent or late in this period.</p>;
  }
  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {r.days.map((d) => (
          <li key={`${d.date}-${d.batchId}`} className="space-y-2 rounded-lg border p-3">
            <p className="text-sm font-medium">{fmtDate(d.date)} <span className="font-normal text-muted-foreground">· {d.batchName}</span></p>
            {d.absent.length > 0 && (
              <p className="text-sm"><span className="mr-1 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-200">Absent {d.absent.length}</span>
                {d.absent.map((s, i) => <span key={s.studentId}>{i > 0 && ", "}<StudentLink s={s} /></span>)}
              </p>
            )}
            {d.late.length > 0 && (
              <p className="text-sm"><span className="mr-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">Late {d.late.length}</span>
                {d.late.map((s, i) => <span key={s.studentId}>{i > 0 && ", "}<StudentLink s={s} />{s.minutesLate ? <span className="text-muted-foreground"> {s.minutesLate} min</span> : null}</span>)}
              </p>
            )}
          </li>
        ))}
      </ul>
      {r.truncated.days && <p className="text-xs text-muted-foreground">Older days are not shown. Pick a shorter date range to see them.</p>}
    </div>
  );
}

function AttentionPanel({ r }: { r: PresenceReport }) {
  const flagged = r.students.filter((s) => s.flags.repeatLate || s.flags.repeatAbsent || s.flags.lowAttendance);
  if (flagged.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No one needs attention in this period.</p>;
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        Shown when a student was late or absent {REPORT_LIMITS.repeatLateMin}+ times, or attended under {REPORT_LIMITS.lowAttendancePct}% of at least {REPORT_LIMITS.lowAttendanceMinClasses} marked classes.
      </p>
      <ul className="divide-y rounded-lg border">
        {flagged.map((s) => (
          <li key={s.studentId} className="space-y-1 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium"><StudentLink s={s} /></p>
              <AttendanceBar pct={s.attendancePct} />
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {reasons(s).map((t) => <li key={t} className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">{t}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StudentsPanel({ r }: { r: PresenceReport }) {
  if (r.students.length === 0) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No attendance marks in this period.</p>;
  return (
    <div className="space-y-2">
      <ul className="divide-y rounded-lg border">
        {r.students.map((s) => (
          <li key={s.studentId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3">
            <div>
              <p className="font-medium"><StudentLink s={s} /></p>
              <p className="text-xs text-muted-foreground">
                {s.present} present · {s.absent} absent · {s.late} late{s.avgMinutesLate ? ` (avg ${s.avgMinutesLate} min)` : ""}
              </p>
            </div>
            <AttendanceBar pct={s.attendancePct} />
          </li>
        ))}
      </ul>
      {r.truncated.students && <p className="text-xs text-muted-foreground">Showing the first {REPORT_LIMITS.studentsMax} students. Filter by batch to see the rest.</p>}
    </div>
  );
}

export default function PresenceReportPage() {
  const [batchId, setBatchId] = useState<number | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const [tab, setTab] = useState<Tab>("days");

  // "Today" (Bangladesh time) comes from the server; once known, a bad custom range is caught here
  // and shown as a message instead of a failed request.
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-xs text-muted-foreground">Batch
          <select className="block rounded-md border bg-background px-3 py-1.5 text-sm text-foreground" value={batchId ?? ""}
            onChange={(e) => setBatchId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">All batches</option>
            {(data?.batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.archived ? " (archived)" : ""}</option>)}
          </select>
        </label>
        <div role="group" aria-label="Date range" className="flex flex-wrap items-center gap-1.5 text-sm">
          {PRESETS.map((n) => (
            <button key={n} type="button" aria-pressed={!custom && activePreset === n} onClick={() => pickPreset(n)}
              className={`rounded-full border px-3 py-1 ${!custom && activePreset === n ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>Last {n} days</button>
          ))}
          <button type="button" aria-pressed={custom} onClick={() => setCustom((c) => !c)}
            className={`rounded-full border px-3 py-1 ${custom ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>Custom</button>
        </div>
      </div>

      {custom && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="space-y-1 text-xs text-muted-foreground">From
            <input type="date" className="block rounded-md border bg-background px-3 py-1.5 text-sm text-foreground" value={from ?? data?.from ?? ""} max={today}
              onChange={(e) => setFrom(e.target.value || null)} />
          </label>
          <label className="space-y-1 text-xs text-muted-foreground">To
            <input type="date" className="block rounded-md border bg-background px-3 py-1.5 text-sm text-foreground" value={to ?? data?.to ?? ""} max={today}
              onChange={(e) => setTo(e.target.value || null)} />
          </label>
          <p className="text-xs text-muted-foreground">Up to {REPORT_LIMITS.maxRangeDays} days.</p>
        </div>
      )}
      {rangeError && <p role="alert" className="text-sm text-red-500">{rangeError}</p>}

      {isLoading && <p className="text-sm text-muted-foreground">Loading report...</p>}
      {isError && !rangeError && (
        <p className="text-sm text-red-500">{(error as CoachingApiError | null)?.status === 400 ? (error as CoachingApiError).message : "Could not load the report."}{" "}
          <button className="underline" onClick={() => refetch()}>Retry</button></p>
      )}

      {data && (
        <div className={`space-y-4 ${isPlaceholderData ? "opacity-60" : ""}`}>
          <p className="text-xs text-muted-foreground">{fmtDate(data.from)} to {fmtDate(data.to)} · {spanDays} {spanDays === 1 ? "day" : "days"}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Attendance" value={data.summary.attendancePct === null ? "—" : `${data.summary.attendancePct}%`} hint="Late counts as attended" />
            <Stat label="Classes with attendance" value={String(data.summary.classesTaken)} />
            <Stat label="Absent marks" value={String(data.summary.absent)} />
            <Stat label="Late marks" value={String(data.summary.late)} />
          </div>

          <div role="tablist" aria-label="Report sections" className="flex gap-1 border-b">
            {tabs.map((t) => (
              <button key={t.key} role="tab" id={`tab-${t.key}`} aria-selected={tab === t.key} aria-controls={`panel-${t.key}`} onClick={() => setTab(t.key)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t.key ? "border-primary font-medium" : "border-transparent text-muted-foreground hover:text-foreground"}`}>{t.label}</button>
            ))}
          </div>
          <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
            {tab === "days" && <DaysPanel r={data} />}
            {tab === "attention" && <AttentionPanel r={data} />}
            {tab === "students" && <StudentsPanel r={data} />}
          </div>
        </div>
      )}
    </div>
  );
}
