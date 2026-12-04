import { useMemo, useState } from "react";
import { Link } from "wouter";
import {
  ATTENDANCE_LIMITS, can, sameMark, summarizeAttendance, validateAttendanceRecords, type AttendanceStatus,
} from "@ayzen/coaching-core";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { CoachingApiError } from "@/lib/coaching-api";
import { useAttendanceSheet, useSaveAttendance, type AttendanceSheet as Sheet } from "@/lib/coaching-presence-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Text } from "@/components/coaching/okas/form";

type Mark = { status: AttendanceStatus; minutes: string };
type Draft = Record<number, Mark | undefined>;

const STATUS_BTN: Record<AttendanceStatus, { label: string; tone: "good" | "danger" | "warn" }> = {
  present: { label: "Present", tone: "good" },
  absent: { label: "Absent", tone: "danger" },
  late: { label: "Late", tone: "warn" },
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
    return <Empty title="No students on this date">Nobody was enrolled in this batch on {fmtDate(sheet.date)}.</Empty>;
  }

  return (
    <div className="okas-card">
      {sheet.session?.status === "cancelled" && (
        <div className="okas-note" data-tone="danger" style={{ margin: "12px 16px 0" }}>
          This class is cancelled. Undo the cancellation on the syllabus page to take attendance.
        </div>
      )}
      {!sheet.isClassDay && sheet.session?.status !== "cancelled" && (
        <p className="okas-hint" style={{ padding: "12px 16px 0" }}>{fmtDate(sheet.date)} is not a scheduled class day for this batch (extra class).</p>
      )}

      <div className="okas-toolbar" style={{ borderBottom: "1px solid var(--ok-line)" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <Pill tone="good">{summary.present} present</Pill>
          <Pill tone="danger">{summary.absent} absent</Pill>
          <Pill tone="warn">{summary.late} late</Pill>
          <Pill tone="muted">{summary.unmarked} not marked</Pill>
        </div>
        {!locked && summary.unmarked > 0 && (
          <button type="button" className="okas-btn" data-size="sm" onClick={markRestPresent}>Mark everyone else present</button>
        )}
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {sheet.students.map((s) => {
          const m = draft[s.studentId];
          return (
            <li key={s.studentId} style={{ padding: "12px 16px", borderBottom: "1px solid var(--ok-line)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <Av name={s.fullName} id={s.studentId} />
                <p style={{ margin: 0, fontWeight: 600 }}>
                  {s.fullName}
                  {s.nickname && <span className="okas-hint" style={{ fontWeight: 400 }}> ({s.nickname})</span>}
                </p>
              </div>
              <div role="radiogroup" aria-label={`Attendance for ${s.fullName}`} className="okas-mark-row">
                {(Object.keys(STATUS_BTN) as AttendanceStatus[]).map((k) => {
                  const on = m?.status === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={locked}
                      onClick={() => set(s.studentId, k)}
                      className="okas-btn"
                      data-size="sm"
                      data-tone={on ? STATUS_BTN[k].tone : undefined}
                      style={on ? { fontWeight: 650 } : { opacity: 0.75 }}
                    >
                      {STATUS_BTN[k].label}
                    </button>
                  );
                })}
              </div>
              {m?.status === "late" && (
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 8 }}>
                  <label htmlFor={`min-${s.studentId}`} className="okas-hint">Minutes late</label>
                  <div style={{ width: 68 }}>
                    <Text id={`min-${s.studentId}`} inputMode="numeric" value={m.minutes} onChange={(v) => setMinutes(s.studentId, v)} />
                  </div>
                  {QUICK_MINUTES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={locked}
                      className="okas-btn"
                      data-size="sm"
                      data-variant="ghost"
                      onClick={() => setMinutes(s.studentId, String(q))}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {!locked && (
        <div className="okas-sticky-save">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              className="okas-btn"
              data-variant="primary"
              disabled={save.isPending || records.length === 0 || !!firstError}
              onClick={submit}
            >
              {save.isPending ? "Saving..." : records.length ? `Save ${records.length} ${records.length === 1 ? "change" : "changes"}` : "Nothing to save"}
            </button>
            {saved && records.length === 0 && <span role="status" className="okas-hint" style={{ color: "#9be8bf" }}>{saved}</span>}
          </div>
          {firstError && (
            <p role="alert" className="okas-err">
              {firstError.message}. Late students need minutes late ({ATTENDANCE_LIMITS.minutesLateMin}-{ATTENDANCE_LIMITS.minutesLateMax}).
            </p>
          )}
          {save.isError && <p role="alert" className="okas-err">{(save.error as CoachingApiError).message}</p>}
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

  if (isLoading) return <Loading rows={5} />;
  if (isError || !data) {
    const notFound = (error as CoachingApiError | null)?.status === 404;
    return (
      <Empty
        title={notFound ? "Batch not found" : "Could not load attendance"}
        action={
          <div className="okas-empty-actions">
            {!notFound && <button className="okas-btn" onClick={() => refetch()}>Retry</button>}
            <Link href="/coaching/presence" className="okas-btn" data-variant="ghost">Back to today</Link>
          </div>
        }
      >
        {notFound ? "This batch may have been archived or removed." : undefined}
      </Empty>
    );
  }

  return (
    <>
      <PageHead
        eyebrow="Attendance"
        title={data.batch.name}
        sub={`${data.batch.subject} · ${data.batch.classLevel}`}
        actions={
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
            <div style={{ width: 170 }}>
              <label htmlFor="sheet-date" className="okas-label">Date</label>
              <Text
                id="sheet-date"
                type="date"
                value={data.date}
                onChange={(v) => v && setDate(v === data.today ? null : v)}
              />
            </div>
          </div>
        }
      />
      <div style={{ opacity: isPlaceholderData ? 0.6 : 1 }}>
        <SheetBody key={`${data.batch.id}-${data.date}`} sheet={data} canMark={canMark} />
      </div>
    </>
  );
}
