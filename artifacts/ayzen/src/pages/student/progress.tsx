/**
 * Progress report: attendance, marks and syllabus coverage rolled up from the
 * student's own rows. The signal (on track / watch / at risk) is the server's
 * blunt rule, shown next to the numbers it was computed from.
 */
import { Activity, CalendarCheck2, GraduationCap, ListChecks } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { Card, Stat, Pill, BarRow, Empty, Loading, ErrorNote } from "@/components/coaching/okas/ui";
import { useProgressReport, type ProgressSignal } from "@/lib/student-app-api";

const SIGNAL_LABEL: Record<ProgressSignal, string> = {
  on_track: "On track",
  watch: "Keep an eye",
  at_risk: "Needs attention",
  no_data: "No data yet",
};

const SIGNAL_TONE: Record<ProgressSignal, "good" | "warn" | "danger" | "muted"> = {
  on_track: "good",
  watch: "warn",
  at_risk: "danger",
  no_data: "muted",
};

export default function StudentProgressPage() {
  const report = useProgressReport();
  const overall = report.data?.overall;
  const subjects = report.data?.subjects ?? [];

  return (
    <>
      <StudentPageHead
        eyebrow="Academics"
        title="Progress report"
        sub={report.data ? `Attendance, marks and syllabus together` : undefined}
        back="/student/more"
      />

      {report.isLoading && <Loading rows={4} />}
      {report.error && <ErrorNote error={report.error} onRetry={() => void report.refetch()} />}

      {!report.isLoading && !report.error && !overall && (
        <Empty title="Nothing to report yet">
          Attendance, marks and syllabus coverage all start empty until your classes begin.
        </Empty>
      )}

      {overall && (
        <>
          <div className="student-kpis">
            <Stat
              label="Attendance"
              value={`${overall.attendanceRate}%`}
              hint={`${overall.present} of ${overall.classes} classes`}
              tone={overall.attendanceRate < 75 ? "warn" : undefined}
              icon={<CalendarCheck2 size={14} />}
            />
            <Stat
              label="Test average"
              value={overall.testPercentage === null ? "-" : `${overall.testPercentage}%`}
              hint={`${overall.tests} paper${overall.tests === 1 ? "" : "s"} graded`}
              icon={<GraduationCap size={14} />}
            />
            <Stat
              label="Syllabus"
              value={`${overall.syllabusPercentage}%`}
              hint={`${overall.topicsDone} of ${overall.topics} topics done`}
              icon={<ListChecks size={14} />}
            />
          </div>

          <Card
            title="How you are doing"
            sub="Computed from your own attendance, marks and syllabus rows"
            right={<Pill tone={SIGNAL_TONE[overall.signal]} dot>{SIGNAL_LABEL[overall.signal]}</Pill>}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <BarRow pct={overall.attendanceRate} label={`Attendance · ${overall.present} present, ${overall.absent} absent, ${overall.late} late`} />
              <BarRow pct={overall.testPercentage ?? 0} label={`Marks · ${overall.testPercentage === null ? "no papers graded" : `${overall.testPercentage}% average`}`} />
              <BarRow pct={overall.syllabusPercentage} label={`Syllabus · ${overall.topicsDone}/${overall.topics} topics`} />
            </div>
            {(report.data?.strongest || report.data?.needsAttention) && (
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                {report.data?.strongest && <Pill tone="good" dot>Strongest: {report.data.strongest}</Pill>}
                {report.data?.needsAttention && <Pill tone="danger" dot>Focus: {report.data.needsAttention}</Pill>}
              </div>
            )}
          </Card>

          <Card title="Subject by subject" sub="Same three measures, per subject" flush>
            {subjects.length === 0 ? (
              <Empty title="No subject data yet">Your batches do not have attendance or marks rows yet.</Empty>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "4px 2px" }}>
                {subjects.map((s) => (
                  <div key={s.subject}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <b style={{ fontSize: 13 }}>{s.subject}</b>
                      <Pill tone={SIGNAL_TONE[s.signal]} dot>
                        {SIGNAL_LABEL[s.signal]}
                      </Pill>
                    </div>
                    <BarRow pct={s.attendanceRate} label={`Attendance ${s.attendanceRate}% · ${s.present}/${s.classes}`} />
                    <BarRow
                      pct={s.testPercentage ?? 0}
                      tone={s.testPercentage !== null && s.testPercentage < 50 ? "warn" : undefined}
                      label={`Marks ${s.testPercentage === null ? "-" : `${s.testPercentage}%`} · ${s.tests} paper${s.tests === 1 ? "" : "s"}`}
                    />
                    <BarRow pct={s.syllabusPercentage} label={`Syllabus ${s.syllabusPercentage}% · ${s.topicsDone}/${s.topics}`} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--ok-muted)", padding: "2px 2px 8px" }}>
            <Activity size={12} />
            At risk = attendance below 60% or average below 33%. Watch = below 75% or 50%.
          </div>
        </>
      )}
    </>
  );
}
