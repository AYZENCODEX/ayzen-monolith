import { useState } from "react";
import { useBatches } from "@/lib/coaching-api";
import { useTest, useTests } from "@/lib/coaching-extras-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill, dayMonth } from "@/components/coaching/okas/ui";
import { Select } from "@/components/coaching/okas/form";

/** Pick a test, see everyone ranked by marks. Ties share a rank. */
export default function TestsResults() {
  const [batch, setBatch] = useState("");
  const [testId, setTestId] = useState("");
  const batches = useBatches("active");
  const tests = useTests(batch ? Number(batch) : null);
  const detail = useTest(testId ? Number(testId) : null);
  const scored = (detail.data?.students ?? []).filter((s) => s.marks !== null).sort((a, b) => (b.marks ?? 0) - (a.marks ?? 0));
  const absent = (detail.data?.students ?? []).filter((s) => s.marks === null);
  let rank = 0, prev: number | null = null;
  const ranked = scored.map((s, i) => { if (s.marks !== prev) { rank = i + 1; prev = s.marks; } return { ...s, rank }; });
  return (
    <>
      <PageHead eyebrow="Classroom" title="Results & ranking" sub="Pick a test to see who led the class." />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 16 }}>
        <Select id="tr-batch" ariaLabel="Batch" value={batch} onChange={(v) => { setBatch(v); setTestId(""); }}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b: { id: number; name: string }) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select id="tr-test" ariaLabel="Test" value={testId} onChange={setTestId}>
          <option value="">Choose a test</option>
          {(tests.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.title} · {dayMonth(t.testDate)}</option>)}
        </Select>
      </div>
      {!testId ? <Empty title="Choose a test">Results and the ranking show here.</Empty> : detail.isLoading ? <Loading rows={5} /> : detail.isError || !detail.data || !detail.data.test ? <ErrorNote onRetry={() => detail.refetch()}>Could not load results.</ErrorNote> : (
        <>
          <p className="okas-hint" style={{ marginBottom: 8 }}>{detail.data.test.title} · out of {detail.data.test.maxMarks} · {ranked.length} marked{absent.length ? `, ${absent.length} without marks` : ""}</p>
          {ranked.length === 0 ? <Empty title="No marks entered yet" /> : (
            <div className="okas-card" style={{ padding: 0 }}>
              {ranked.map((s) => (
                <div key={s.id} className="okas-row" style={{ padding: "10px 16px", gap: 12, borderBottom: "1px solid var(--ok-line, rgba(255,255,255,.06))" }}>
                  <b style={{ width: 28, textAlign: "right" }}>{s.rank}</b>
                  <Av name={s.name} id={s.id} size="sm" />
                  <span style={{ flex: 1, minWidth: 0 }}>{s.name}</span>
                  <span>{s.marks}/{detail.data.test.maxMarks}</span>
                  <Pill tone={(s.pct ?? 0) >= 60 ? "good" : (s.pct ?? 0) >= 40 ? "warn" : "danger"}>{s.pct ?? 0}% {s.grade ?? ""}</Pill>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
