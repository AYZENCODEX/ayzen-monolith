import { useLocation } from "wouter";
import { CalendarClock, MapPin, NotebookText } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useClassDetail, prettyDay, prettyTime } from "@/lib/student-app-api";
import { Empty, Loading } from "@/components/coaching/okas/ui";

/** `/student/classes/:sessionId` — the id comes from the URL, and the server
 *  answers 404 unless that session belongs to one of the caller's batches. */
export default function StudentClassPage() {
  const [location] = useLocation();
  const raw = location.split("/").filter(Boolean).pop() ?? "";
  const sessionId = /^\d+$/.test(raw) ? Number(raw) : null;
  const detail = useClassDetail(sessionId);

  if (sessionId === null) {
    return (
      <>
        <StudentPageHead eyebrow="Class" title="Not found" back="/student/schedule" />
        <Empty title="That link is broken">Open the class from your schedule instead.</Empty>
      </>
    );
  }

  if (detail.isLoading) {
    return (
      <>
        <StudentPageHead eyebrow="Class" title="Loading" back="/student/schedule" />
        <Loading rows={4} />
      </>
    );
  }

  if (detail.isError || !detail.data) {
    return (
      <>
        <StudentPageHead eyebrow="Class" title="Not available" back="/student/schedule" />
        <Empty title="This class is not on your schedule">If you think that is wrong, message the coaching office.</Empty>
      </>
    );
  }

  const cls = detail.data;
  const attendanceTone = cls.myAttendance === "absent" ? "danger" : cls.myAttendance ? "accent" : "muted";

  return (
    <>
      <StudentPageHead eyebrow={prettyDay(cls.sessionDate, { weekday: true, year: true })} title={cls.subject} back="/student/schedule" sub={cls.batchName} />

      <section className="student-list" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <Row icon={<CalendarClock size={14} />} label="Time" value={`${prettyTime(cls.startTime) || "--"}${cls.endTime ? ` - ${prettyTime(cls.endTime)}` : ""}`} />
        <Row icon={<MapPin size={14} />} label="Room" value={cls.location || "Not set"} />
        <Row icon={<NotebookText size={14} />} label="Topic" value={cls.topicTitle || "No topic recorded"} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span className="student-label">Your attendance</span>
          <span className="okas-pill" data-tone={attendanceTone}>
            {cls.myAttendance ?? "not marked"}
          </span>
        </div>
        {cls.attendanceNote && (
          <div style={{ fontSize: 12.5, color: "var(--ok-text-2)", background: "var(--ok-panel-3)", padding: "9px 11px", borderRadius: 10 }}>
            {cls.attendanceNote}
          </div>
        )}
      </section>

      {cls.note && (
        <section>
          <div className="student-label" style={{ marginBottom: 7 }}>
            Class note
          </div>
          <div className="student-list" style={{ padding: 14, fontSize: 13, lineHeight: 1.55, color: "var(--ok-text-2)", whiteSpace: "pre-wrap" }}>
            {cls.note}
          </div>
        </section>
      )}

      <section>
        <div className="student-label" style={{ marginBottom: 7 }}>
          Syllabus progress
        </div>
        <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-text-2)" }}>
          {cls.topicCompleted ? "This topic is marked complete." : "This topic is still in progress."}
        </div>
      </section>
    </>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
      <span style={{ color: "var(--ok-accent)" }}>{icon}</span>
      <span className="student-label" style={{ flex: 1 }}>
        {label}
      </span>
      <span style={{ fontSize: 13, fontWeight: 600 }}>{value}</span>
    </div>
  );
}
