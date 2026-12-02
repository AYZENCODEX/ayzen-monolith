import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ATTENDANCE_LIMITS, can, sameMark, summarizeAttendance, validateAttendanceRecords, type AttendanceStatus,
} from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import { useAttendanceSheet, useSaveAttendance, type AttendanceSheet as Sheet } from "@/lib/coaching-presence-api";

type Mark = { status: AttendanceStatus; minutes: string };
type Draft = Record<number, Mark | undefined>;

const STATUS_BTN: Record<AttendanceStatus, { label: string; on: string }> = {
  present: { label: "Present", on: "bg-emerald-600 text-white" },
  absent: { label: "Absent", on: "bg-red-600 text-white" },
  late: { label: "Late", on: "bg-amber-500 text-white" },
};
const QUICK_MINUTES = [5, 10, 15, 30];

function initialDraft(sheet: Sheet): Draft {
  const d: Draft = {};
  for (const s of sheet.students) if (s.status) d[s.studentId] = { status: s.status, minutes: s.minutesLate ? String(s.minutesLate) : "" };
  return d;
}

function toRecord(studentId: number, m: Mark) {
  return { studentId, status: m.status, minutesLate: m.status === "late" ? m.minutes : undefined };
}

function SheetBody({ sheet, canMark }: { sheet: Sheet; canMark: boolean }) {
  const [draft, setDraft] = useState<Draft>(() => initialDraft(sheet));
  const [saved, setSaved] = useState<string | null>(null);
  const save = useSaveAttendance(sheet.batch.id);
  const locked = !canMark || sheet.session?.status === "cancelled" || sheet.batch.status === "archived";

  const server = useMemo(() => new Map(sheet.students.map((s) => [s.studentId, s])), [sheet.students]);
  const marked = sheet.students.filter((s) => draft[s.studentId]);
  const changed = marked.filter((s) => {
    const d = draft[s.studentId]!;
    const srv = server.get(s.studentId)!;
    return !srv.status || !sameMark({ status: d.status, minutesLate: d.status === "late" ? Number(d.minutes) : null }, { status: srv.status, minutesLate: srv.minutesLate });
  });
  const records = changed.map((s) => toRecord(s.studentId, draft[s.studentId]!));
  const check = records.length ? validateAttendanceRecords(records) : null;
  const firstError = check && !check.ok ? check.errors[0] : null;
  const summary = summarizeAttendance(sheet.students.map((s) => ({ status: draft[s.studentId]?.status ?? null })));

  function set(id: number, status: AttendanceStatus) {
    setSaved(null);
    setDraft((d) => ({ ...d, [id]: { status, minutes: status === "late" ? (d[id]?.minutes || "10") : "" } }));
  }
  function setMinutes(id: number, minutes: string) {
    setSaved(null);
    setDraft((d) => ({ ...d, [id]: { status: "late", minutes: minutes.replace(/\D/g, "").slice(0, 3) } }));
  }
  function markRestPresent() {
    setSaved(null);
    setDraft((d) => {
      const n = { ...d };
      for (const s of sheet.students) if (!n[s.studentId]) n[s.studentId] = { status: "present", minutes: "" };
      return n;
    });
  }
  function submit() {
    save.mutate({ date: sheet.date, records }, { onSuccess: (r) => setSaved(`Saved ${r.saved} ${r.saved === 1 ? "mark" : "marks"}.`) });
  }

  if (sheet.students.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No students were enrolled in this batch on {fmtDate(sheet.date)}.</p>;
  }

  return (
    <div className="space-y-3">
      {sheet.session?.status === "cancelled" && <p role="status" className="rounded-md bg-muted p-3 text-sm">This class is cancelled. Undo the cancellation on the syllabus page to take attendance.</p>}
      {!sheet.isClassDay && sheet.session?.status !== "cancelled" && <p className="text-xs text-muted-foreground">{fmtDate(sheet.date)} is not a scheduled class day for this batch (extra class).</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p><strong>{summary.present}</strong> present · <strong>{summary.absent}</strong> absent · <strong>{summary.late}</strong> late · {summary.unmarked} not marked</p>
        {!locked && summary.unmarked > 0 && <button className="rounded-md border px-3 py-1.5 hover:bg-muted" onClick={markRestPresent}>Mark everyone else present</button>}
      </div>

      <ul className="divide-y rounded-lg border">
        {sheet.students.map((s) => {
          const m = draft[s.studentId];
          return (
            <li key={s.studentId} className="space-y-2 p-3">
              <p className="font-medium">{s.fullName}{s.nickname && <span className="ml-1 text-sm font-normal text-muted-foreground">({s.nickname})</span>}</p>
              <div role="radiogroup" aria-label={`Attendance for ${s.fullName}`} className="grid grid-cols-3 overflow-hidden rounded-md border text-sm">
                {(Object.keys(STATUS_BTN) as AttendanceStatus[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={m?.status === k} disabled={locked} onClick={() => set(s.studentId, k)}
                    className={`px-3 py-2 disabled:opacity-60 ${m?.status === k ? STATUS_BTN[k].on : "hover:bg-muted"}`}>{STATUS_BTN[k].label}</button>
                ))}
              </div>
              {m?.status === "late" && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <label htmlFor={`min-${s.studentId}`} className="text-muted-foreground">Minutes late</label>
                  <input id={`min-${s.studentId}`} inputMode="numeric" disabled={locked} className="w-16 rounded-md border bg-background px-2 py-1" value={m.minutes} onChange={(e) => setMinutes(s.studentId, e.target.value)} />
                  {QUICK_MINUTES.map((q) => (
                    <button key={q} type="button" disabled={locked} className="rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted" onClick={() => setMinutes(s.studentId, String(q))}>{q}</button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!locked && (
        <div className="sticky bottom-0 -mx-4 space-y-1 border-t bg-background p-3">
          <div className="flex items-center gap-3">
            <button className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
              disabled={save.isPending || records.length === 0 || !!firstError} onClick={submit}>
              {save.isPending ? "Saving..." : records.length ? `Save ${records.length} ${records.length === 1 ? "change" : "changes"}` : "Nothing to save"}
            </button>
            {saved && records.length === 0 && <span role="status" className="text-sm text-emerald-600">{saved}</span>}
          </div>
          {firstError && <p role="alert" className="text-xs text-red-500">{firstError.message}. Late students need minutes late ({ATTENDANCE_LIMITS.minutesLateMin}-{ATTENDANCE_LIMITS.minutesLateMax}).</p>}
          {save.isError && <p role="alert" className="text-xs text-red-500">{(save.error as CoachingApiError).message}</p>}
        </div>
      )}
    </div>
  );
}

export default function AttendanceSheet({ id }: { id: number }) {
  const me = useCoachingMe().data;
  const [date, setDate] = useState<string | null>(null);
  const { data, isLoading, isError, error, refetch, isPlaceholderData } = useAttendanceSheet(id, date);
  const canMark = !!me && "role" in me && can(me.role, "presence.mark");

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading attendance...</p>;
  if (isError || !data) {
    const notFound = (error as CoachingApiError | null)?.status === 404;
    return (
      <p className="text-sm text-red-500">
        {notFound ? "Batch not found." : <>Could not load attendance. <button className="underline" onClick={() => refetch()}>Retry</button></>}{" "}
        <Link href="/coaching/presence" className="underline">Back to today</Link>
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold">{data.batch.name}</h2>
          <p className="text-sm text-muted-foreground">{data.batch.subject} · {data.batch.classLevel}</p>
        </div>
        <label className="space-y-1 text-xs text-muted-foreground">Date
          <input type="date" className="block rounded-md border bg-background px-3 py-1.5 text-sm text-foreground" value={data.date} min={data.minDate} max={data.today}
            onChange={(e) => e.target.value && setDate(e.target.value === data.today ? null : e.target.value)} />
        </label>
      </div>
      {/* key = batch + date: switching date starts a fresh draft; saving keeps the same draft. */}
      <div className={isPlaceholderData ? "opacity-60" : ""}>
        <SheetBody key={`${data.batch.id}-${data.date}`} sheet={data} canMark={canMark} />
      </div>
    </div>
  );
}
