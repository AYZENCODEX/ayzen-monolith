import { useMemo, useState } from "react";
import { Link } from "wouter";
import { MapPin, ChevronRight } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useSchedule, prettyDay, prettyTime, todayIso, addDaysIso } from "@/lib/student-app-api";
import { Empty } from "@/components/coaching/okas/ui";

const DAYS_AHEAD = 14;

export default function StudentSchedulePage() {
  const today = todayIso();
  const [selected, setSelected] = useState(today);
  const from = today;
  const to = addDaysIso(today, DAYS_AHEAD - 1);
  const schedule = useSchedule(from, to);
  const classes = schedule.data?.classes ?? [];

  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDaysIso(today, i)), [today]);
  const byDay = useMemo(() => {
    const map = new Map<string, typeof classes>();
    for (const cls of classes) {
      const key = cls.sessionDate.slice(0, 10);
      const bucket = map.get(key) ?? [];
      bucket.push(cls);
      map.set(key, bucket);
    }
    for (const bucket of map.values()) {
      bucket.sort((a, b) => (a.startTime ?? "").localeCompare(b.startTime ?? ""));
    }
    return map;
  }, [classes]);

  const dayClasses = byDay.get(selected) ?? [];
  const upcoming = classes.filter((c) => c.sessionDate.slice(0, 10) > selected).slice(0, 6);

  return (
    <>
      <StudentPageHead eyebrow="Schedule" title="Your classes" sub="Next two weeks, straight from the coaching desk" />

      <div className="student-days" role="tablist" aria-label="Pick a day">
        {days.map((iso) => {
          const count = (byDay.get(iso) ?? []).length;
          return (
            <button
              key={iso}
              type="button"
              role="tab"
              aria-selected={iso === selected}
              className="student-day"
              data-on={iso === selected ? "1" : "0"}
              onClick={() => setSelected(iso)}
            >
              <span className="student-day-dow">{prettyDay(iso, { weekday: true }).split(",")[0]}</span>
              <span className="student-day-num">{Number(iso.slice(8, 10))}</span>
              <span className="student-day-dot" style={{ opacity: count > 0 ? 0.9 : 0 }} />
            </button>
          );
        })}
      </div>

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          {prettyDay(selected, { weekday: true })}
        </div>
        <div className="student-list">
          {schedule.isLoading ? (
            <div style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading schedule...</div>
          ) : dayClasses.length === 0 ? (
            <div style={{ padding: 14 }}>
              <Empty title="No class on this day">Rest day, or the office has not scheduled it yet.</Empty>
            </div>
          ) : (
            dayClasses.map((cls) => (
              <Link key={cls.sessionId} href={`/student/classes/${cls.sessionId}`} className="student-row">
                <span className="student-row-time">
                  {prettyTime(cls.startTime) || "--"}
                  {cls.endTime && <span style={{ display: "block", fontWeight: 500, fontSize: 10, color: "var(--ok-muted)" }}>{prettyTime(cls.endTime)}</span>}
                </span>
                <span className="student-row-main">
                  <span className="student-row-title">{cls.subject}</span>
                  <span className="student-row-sub">
                    {cls.topicTitle || cls.batchName}
                    {cls.location ? ` · ${cls.location}` : ""}
                  </span>
                </span>
                <span className="student-row-right">
                  {cls.myAttendance ? (
                    <span className="okas-pill" data-tone={cls.myAttendance === "absent" ? "danger" : "accent"}>
                      {cls.myAttendance}
                    </span>
                  ) : (
                    <ChevronRight size={15} style={{ color: "var(--ok-muted-2)" }} />
                  )}
                </span>
              </Link>
            ))
          )}
        </div>
      </section>

      {upcoming.length > 0 && (
        <section>
          <div className="student-label" style={{ marginBottom: 7 }}>
            After {prettyDay(selected, { weekday: true })}
          </div>
          <div className="student-list">
            {upcoming.map((cls) => (
              <Link key={`u-${cls.sessionId}`} href={`/student/classes/${cls.sessionId}`} className="student-row">
                <span className="student-row-time">{prettyDay(cls.sessionDate, { weekday: true })}</span>
                <span className="student-row-main">
                  <span className="student-row-title">{cls.subject}</span>
                  <span className="student-row-sub">
                    {prettyTime(cls.startTime)}
                    {cls.location ? (
                      <>
                        {" · "}
                        <MapPin size={10} style={{ verticalAlign: "-1px" }} /> {cls.location}
                      </>
                    ) : null}
                  </span>
                </span>
                <ChevronRight size={15} style={{ color: "var(--ok-muted-2)" }} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
