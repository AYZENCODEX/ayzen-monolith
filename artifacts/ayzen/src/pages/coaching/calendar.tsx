import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight, Clock, MapPin, Users } from "lucide-react";
import { formatSchedule, formatTime12 } from "@ayzen/coaching-core";
import { useBatches } from "@/lib/coaching-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat } from "@/components/coaching/okas/ui";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const DOW_LABEL = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Month grid built Monday-first, with leading/trailing days from the neighbouring months. */
function buildMonth(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const start = new Date(year, month, 1 - lead);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export default function ClassCalendar() {
  const today = new Date();
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState<string>(ymd(today));
  const { data: batches, isLoading, isError, refetch } = useBatches("active");

  const days = useMemo(() => buildMonth(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const monthLabel = cursor.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  /** batches keyed by weekday for the month grid */
  const byDay = useMemo(() => {
    const map = new Map<string, typeof batches>();
    for (const b of batches ?? []) {
      for (const d of b.classDays) {
        const key = String(d).slice(0, 3).toLowerCase();
        const list = map.get(key) ?? [];
        list.push(b);
        map.set(key, list);
      }
    }
    for (const list of map.values()) if (list) list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    return map;
  }, [batches]);

  const selectedBatches = useMemo(() => {
    const d = new Date(`${selected}T12:00:00`);
    return byDay.get(DAY_KEYS[d.getDay()]) ?? [];
  }, [byDay, selected]);

  const weeklyMinutes = (batches ?? []).reduce((sum, b) => {
    const [sh, sm] = b.startTime.split(":").map(Number);
    const [eh, em] = b.endTime.split(":").map(Number);
    const mins = Math.max(0, eh * 60 + em - (sh * 60 + sm));
    return sum + mins * b.classDays.length;
  }, 0);

  const todayKey = ymd(today);
  const todayCount = byDay.get(DAY_KEYS[today.getDay()])?.length ?? 0;

  return (
    <>
      <PageHead
        eyebrow="Workspace"
        title="Class calendar"
        sub="every active batch plotted on its weekly class days"
        actions={
          <>
            <Link href="/coaching/presence" className="okas-btn">Take attendance</Link>
            <Link href="/coaching/batches/new" className="okas-btn" data-variant="primary">New batch</Link>
          </>
        }
      />

      <div className="okas-grid" data-cols="3">
        <Stat label="Classes today" value={String(todayCount)} tone="accent" hint={<span>{today.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}</span>} />
        <Stat label="Active batches" value={String((batches ?? []).length)} hint={<span>{new Set((batches ?? []).flatMap((b) => b.classDays)).size} teaching days a week</span>} />
        <Stat label="Weekly teaching time" value={`${Math.round((weeklyMinutes / 60) * 10) / 10}h`} hint={<span>{weeklyMinutes} minutes scheduled</span>} />
      </div>

      <div className="okas-grid" data-cols="2-1">
        <Card
          title={monthLabel}
          sub="classes repeat every week on the batch's class days"
          right={
            <div className="okas-inline">
              <button type="button" className="okas-icon-btn" aria-label="Previous month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>
                <ChevronLeft />
              </button>
              <button type="button" className="okas-btn" data-size="sm" onClick={() => { setCursor(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(todayKey); }}>Today</button>
              <button type="button" className="okas-icon-btn" aria-label="Next month" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>
                <ChevronRight />
              </button>
            </div>
          }
        >
          {isLoading ? (
            <Loading rows={6} />
          ) : isError ? (
            <ErrorNote onRetry={() => void refetch()}>Could not load batches.</ErrorNote>
          ) : (
            <div className="okas-cal">
              {DOW_LABEL.map((d) => <div key={d} className="okas-cal-dow">{d}</div>)}
              {days.map((d) => {
                const key = ymd(d);
                const inMonth = d.getMonth() === cursor.getMonth();
                const list = byDay.get(DAY_KEYS[d.getDay()]) ?? [];
                return (
                  <button
                    key={key}
                    type="button"
                    className="okas-cal-cell"
                    data-out={!inMonth ? "true" : undefined}
                    data-today={key === todayKey ? "true" : undefined}
                    onClick={() => setSelected(key)}
                    style={{ textAlign: "left", cursor: "pointer", borderWidth: key === selected ? 1 : undefined, borderColor: key === selected ? "var(--ok-accent-line)" : undefined }}
                    aria-pressed={key === selected}
                  >
                    <span className="okas-cal-day">{d.getDate()}</span>
                    {list.slice(0, 2).map((b) => (
                      <span key={b.id} className="okas-cal-chip" title={`${b.name} · ${b.startTime}`}>
                        {b.startTime} {b.name}
                      </span>
                    ))}
                    {list.length > 2 && <span className="okas-cal-more">+{list.length - 2} more</span>}
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card
          title={new Date(`${selected}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}
          sub={`${selectedBatches.length} ${selectedBatches.length === 1 ? "class" : "classes"} scheduled`}
        >
          {selectedBatches.length === 0 ? (
            <Empty title="No classes this day">Pick another day on the calendar, or add class days to a batch.</Empty>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {selectedBatches.map((b) => (
                <div key={b.id} className="okas-mreg-row" style={{ alignItems: "flex-start", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
                    <Clock size={13} style={{ color: "var(--ok-accent)", flex: "0 0 auto" }} />
                    <b style={{ fontSize: 13 }}>{formatTime12(b.startTime)} – {formatTime12(b.endTime)}</b>
                    <Pill tone="info" >{b.subject}</Pill>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", flexWrap: "wrap" }}>
                    <Link href={`/coaching/presence/batch/${b.id}`} style={{ fontSize: 13, fontWeight: 600 }}>{b.name}</Link>
                    <span className="okas-meta" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <Users size={11} /> {b.enrolled}/{b.capacity}
                    </span>
                    {b.location && <span className="okas-meta" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><MapPin size={11} /> {b.location}</span>}
                    <span className="okas-meta" style={{ marginLeft: "auto" }}>{formatSchedule(b)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Weekly timetable" sub="all active batches sorted by start time">
        {(batches ?? []).length === 0 ? (
          <Empty title="No active batches" action={<Link href="/coaching/batches/new" className="okas-btn" data-size="sm" data-variant="primary">Create a batch</Link>}>
            The calendar fills up as soon as you create a batch with class days.
          </Empty>
        ) : (
          <div className="okas-table-wrap">
            <table className="okas-table">
              <thead>
                <tr><th>Batch</th><th>Days</th><th>Time</th><th>Room</th><th className="okas-right">Seats</th></tr>
              </thead>
              <tbody>
                {[...(batches ?? [])].sort((a, b) => a.startTime.localeCompare(b.startTime)).map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link href={`/coaching/batches/edit/${b.id}`} className="okas-name" style={{ display: "block" }}>{b.name}</Link>
                      <span className="okas-meta">{b.subject} · {b.classLevel}</span>
                    </td>
                    <td className="okas-dim">{formatSchedule(b).split(" · ")[0]}</td>
                    <td className="okas-num" style={{ fontSize: 12.5 }}>{formatTime12(b.startTime)} – {formatTime12(b.endTime)}</td>
                    <td className="okas-dim">{b.location || "—"}</td>
                    <td className="okas-right okas-num">{b.enrolled}/{b.capacity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
