/**
 * Marksheet: my graded papers, grouped by subject. Percentages are weighted by
 * marks (obtained/total), so a 100-mark paper counts more than a 20-mark class
 * test, exactly as the API computes them.
 */
import { useState } from "react";
import { Award, BookOpen, Percent } from "lucide-react";
import { StudentPageHead } from "@/components/student/student-shell";
import { Card, Stat, Pill, BarRow, Empty, Loading, ErrorNote, Tabs } from "@/components/coaching/okas/ui";
import { useMarksheet, prettyDay } from "@/lib/student-app-api";

function gradeTone(pct: number): "good" | "warn" | "danger" {
  if (pct >= 60) return "good";
  if (pct >= 40) return "warn";
  return "danger";
}

export default function StudentMarksheetPage() {
  const [tab, setTab] = useState<"subjects" | "papers">("subjects");
  const sheet = useMarksheet();
  const overall = sheet.data?.overall;
  const subjects = sheet.data?.subjects ?? [];
  const results = sheet.data?.results ?? [];

  return (
    <>
      <StudentPageHead
        eyebrow="Academics"
        title="Marksheet"
        sub={overall ? `${overall.tests} graded paper${overall.tests === 1 ? "" : "s"} · ${overall.obtained}/${overall.total} marks` : "Your graded papers"}
        back="/student/more"
      />

      <div className="student-kpis">
        <Stat
          label="Overall"
          value={overall ? `${overall.percentage}%` : "-"}
          hint={overall ? `Grade ${overall.grade}` : "No marks yet"}
          tone={overall ? (overall.percentage >= 60 ? "accent" : overall.percentage >= 40 ? "warn" : "danger") : undefined}
          icon={<Percent size={14} />}
        />
        <Stat label="Subjects" value={subjects.length} icon={<BookOpen size={14} />} />
        <Stat
          label="Best subject"
          value={subjects[0]?.subject ?? "-"}
          hint={subjects[0] ? `${subjects[0].percentage}%` : ""}
          icon={<Award size={14} />}
        />
      </div>

      <Tabs
        tabs={[
          { key: "subjects", label: "By subject", count: subjects.length },
          { key: "papers", label: "All papers", count: results.length },
        ]}
        value={tab}
            onChange={(v) => setTab(v === "papers" ? "papers" : "subjects")}
      />

      {sheet.isLoading && <Loading rows={4} />}
      {sheet.error && <ErrorNote error={sheet.error} onRetry={() => void sheet.refetch()} />}

      {!sheet.isLoading && !sheet.error && tab === "subjects" && (
        <Card title="Subject performance" sub="Weighted by marks, best subject first">
          {subjects.length === 0 ? (
            <Empty title="No marks published yet">
              Your marksheet fills up as teachers publish results for your batch.
            </Empty>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {subjects.map((s) => (
                <div key={s.subject}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <b style={{ fontSize: 13 }}>{s.subject}</b>
                    <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span style={{ fontSize: 12, color: "var(--ok-muted)" }}>
                        {s.obtained}/{s.total} · {s.tests} test{s.tests === 1 ? "" : "s"}
                      </span>
                      <Pill tone={gradeTone(s.percentage)}>{s.grade}</Pill>
                    </span>
                  </div>
                  <BarRow pct={s.percentage} label={`${s.percentage}% · best ${s.best}% · last ${prettyDay(s.lastTestDate)}`} />
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {!sheet.isLoading && !sheet.error && tab === "papers" && (
        <Card title="Every paper" sub="Newest first" flush>
          {results.length === 0 ? (
            <Empty title="No graded papers">Nothing has been published for you yet.</Empty>
          ) : (
            <div className="student-list">
              {results.map((r) => (
                <div key={r.id} className="student-row">
                  <div className="student-row-time">{prettyDay(r.testDate)}</div>
                  <div className="student-row-main">
                    <div className="student-row-title">{r.title || r.subject}</div>
                    <div className="student-row-sub">
                      {r.subject}
                      {r.note ? ` · ${r.note}` : ""}
                    </div>
                  </div>
                  <div className="student-row-right">
                    <b style={{ fontSize: 13 }}>
                      {r.obtained}/{r.total}
                    </b>
                    <span style={{ fontSize: 11, color: "var(--ok-muted)", marginLeft: 6 }}>{r.percentage}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </>
  );
}
