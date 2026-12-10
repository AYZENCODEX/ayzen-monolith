import { useMemo } from "react";
import { StudentPageHead } from "@/components/student/student-shell";
import { useAttendance, useOverview, prettyDay } from "@/lib/student-app-api";
import { Empty, Ring } from "@/components/coaching/okas/ui";

const STATUS_TONE: Record<string, "good" | "danger" | "warn" | "muted"> = {
  present: "good",
  absent: "danger",
  late: "warn",
  excused: "muted",
};

export default function StudentAttendancePage() {
  const overview = useOverview();
  const attendance = useAttendance(180);
  const summary = overview.data?.attendance;

  const grouped = useMemo(() => {
    const records = attendance.data?.records ?? [];
    const map = new Map<string, typeof records>();
    for (const record of records) {
      const key = String(record.classDate).slice(0, 7);
      const bucket = map.get(key) ?? [];
      bucket.push(record);
      map.set(key, bucket);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [attendance.data]);

  return (
    <>
      <StudentPageHead eyebrow="Attendance" title="Your record" sub="Marked by your teacher in class" />

      {summary && (
        <section className="student-list" style={{ padding: 16, display: "flex", alignItems: "center", gap: 16 }}>
          <Ring pct={summary.attendanceRate} size="sm" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 650 }}>
              {summary.present + summary.late} of {summary.totalClasses} classes attended
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", marginTop: 8, fontSize: 11.5, color: "var(--ok-text-2)" }}>
              <span>{summary.present} present</span>
              <span>{summary.absent} absent</span>
              <span>{summary.late} late</span>
              <span>{summary.excused} excused</span>
            </div>
          </div>
        </section>
      )}

      {attendance.isLoading ? (
        <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading attendance...</div>
      ) : grouped.length === 0 ? (
        <Empty title="No attendance yet">Once your teacher takes the first register, it shows up here.</Empty>
      ) : (
        grouped.map(([month, records]) => (
          <section key={month}>
            <div className="student-label" style={{ marginBottom: 7 }}>
              {prettyDay(`${month}-01`, { year: true }).replace(/^\d+ /, "")}
            </div>
            <div className="student-list">
              {records.map((record) => (
                <div key={record.id} className="student-row">
                  <span className="student-row-time">{prettyDay(record.classDate)}</span>
                  <span className="student-row-main">
                    <span className="student-row-title">{record.subject || "Class"}</span>
                    {record.remarks && <span className="student-row-sub">{record.remarks}</span>}
                  </span>
                  <span className="student-row-right">
                    <span className="okas-pill" data-tone={STATUS_TONE[record.status] ?? "muted"}>
                      {record.status}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </>
  );
}
