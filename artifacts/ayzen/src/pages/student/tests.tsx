import { StudentPageHead } from "@/components/student/student-shell";
import { useOverview, useTests, prettyDay } from "@/lib/student-app-api";
import { BarRow, Empty } from "@/components/coaching/okas/ui";

export default function StudentTestsPage() {
  const overview = useOverview();
  const tests = useTests();
  const rows = tests.data?.tests ?? [];
  const avg = overview.data?.tests.averagePercentage ?? 0;

  return (
    <>
      <StudentPageHead eyebrow="Tests" title="Results" sub="Marks recorded by your teacher" />

      <section className="student-list" style={{ padding: 16 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
          <span className="student-label">Weighted average</span>
          <span style={{ fontSize: 18, fontWeight: 700 }}>{avg}%</span>
        </div>
        <BarRow pct={avg} tone={avg < 40 ? "danger" : avg < 60 ? "warn" : undefined} />
        <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--ok-muted)" }}>{rows.length} test{rows.length === 1 ? "" : "s"} recorded</div>
      </section>

      {tests.isLoading ? (
        <div className="student-list" style={{ padding: 14, fontSize: 12.5, color: "var(--ok-muted)" }}>Loading results...</div>
      ) : rows.length === 0 ? (
        <Empty title="No results yet">Marks show up here as soon as a test is graded.</Empty>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((test) => (
            <section key={test.id} className="student-list" style={{ padding: 14 }}>
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 650 }}>{test.title}</div>
                  <div style={{ fontSize: 11.5, color: "var(--ok-muted)", marginTop: 2 }}>
                    {test.subject ? `${test.subject} · ` : ""}
                    {prettyDay(test.testDate)}
                  </div>
                </div>
                <div style={{ textAlign: "right", flex: "none" }}>
                  <div style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {test.marksObtained}/{test.marksTotal}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--ok-muted)" }}>{test.percentage}%</div>
                </div>
              </div>
              <div style={{ marginTop: 9 }}>
                <BarRow pct={test.percentage} tone={test.percentage < 40 ? "danger" : test.percentage < 60 ? "warn" : undefined} />
              </div>
              {test.teacherRemarks && (
                <div style={{ marginTop: 9, fontSize: 12, color: "var(--ok-text-2)", background: "var(--ok-panel-3)", padding: "8px 10px", borderRadius: 9 }}>
                  {test.teacherRemarks}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
