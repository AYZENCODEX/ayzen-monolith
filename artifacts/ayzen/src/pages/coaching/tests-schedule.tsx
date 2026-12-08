import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useBatches } from "@/lib/coaching-api";
import { useTests } from "@/lib/coaching-extras-api";
import { Empty, ErrorNote, Loading, PageHead, Pill, dayMonth } from "@/components/coaching/okas/ui";
import { Select } from "@/components/coaching/okas/form";

const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

/** Upcoming papers first, then the ones already held. Marks are entered from the Enter marks tab. */
export default function TestsSchedule() {
  const [batch, setBatch] = useState("");
  const batches = useBatches("active");
  const tests = useTests(batch ? Number(batch) : null);
  const t0 = today();
  const { upcoming, past } = useMemo(() => {
    const all = tests.data ?? [];
    return {
      upcoming: all.filter((t) => t.testDate.slice(0, 10) >= t0).sort((a, b) => a.testDate.localeCompare(b.testDate)),
      past: all.filter((t) => t.testDate.slice(0, 10) < t0),
    };
  }, [tests.data, t0]);
  return (
    <>
      <PageHead eyebrow="Classroom" title="Test schedule" sub="What is coming up and what has been held." actions={<Link href="/coaching/students/tests" className="okas-btn" data-variant="primary">Create / enter marks</Link>} />
      <div style={{ maxWidth: 260, marginBottom: 14 }}>
        <Select id="ts-batch" ariaLabel="Batch" value={batch} onChange={setBatch}>
          <option value="">All batches</option>
          {(batches.data ?? []).map((b: { id: number; name: string }) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </div>
      {tests.isLoading ? <Loading rows={4} /> : tests.isError ? <ErrorNote onRetry={() => tests.refetch()}>Could not load tests.</ErrorNote> : (
        <>
          <Section title="Upcoming" rows={upcoming} empty="Nothing scheduled." />
          <Section title="Held" rows={past} empty="No past tests yet." />
        </>
      )}
    </>
  );
}

function Section({ title, rows, empty }: { title: string; rows: NonNullable<ReturnType<typeof useTests>["data"]>; empty: string }) {
  return (
    <section style={{ marginBottom: 18 }}>
      <h2 className="okas-eyebrow" style={{ marginBottom: 8 }}>{title}</h2>
      {rows.length === 0 ? <Empty title={empty} /> : (
        <div className="okas-card" style={{ padding: 0 }}>
          {rows.map((t) => (
            <div key={t.id} className="okas-row" style={{ padding: "12px 16px", gap: 12, justifyContent: "space-between", borderBottom: "1px solid var(--ok-line, rgba(255,255,255,.06))" }}>
              <div style={{ minWidth: 0 }}>
                <b>{t.title}</b>
                <div className="okas-hint">{t.batchTitle}{t.topicTitle ? ` · ${t.topicTitle}` : ""} · {dayMonth(t.testDate)} · /{t.maxMarks}</div>
              </div>
              <Pill tone={t.entered >= t.roster && t.roster > 0 ? "good" : "muted"}>{t.entered}/{t.roster} marked</Pill>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
