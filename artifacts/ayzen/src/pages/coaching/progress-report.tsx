import { useState } from "react";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";
import { useStudentProgress, type StudentProgress } from "@/lib/coaching-extras-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Select } from "@/components/coaching/okas/form";

/** Phase 6 — class progress: who is improving, who is slipping, and topic mastery per student. */

function Spark({ points }: { points: { pct: number | null }[] }) {
  const vals = points.map((p) => p.pct).filter((v): v is number => v != null);
  if (vals.length < 2) return <span className="okas-hint">—</span>;
  const w = 60;
  const h = 18;
  const path = vals.map((v, i) => `${i === 0 ? "M" : "L"} ${(i / (vals.length - 1)) * w} ${h - (v / 100) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={60} height={18} aria-hidden>
      <path d={path} fill="none" stroke="var(--ok-accent)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MasteryBar({ pct }: { pct: number | null }) {
  const v = pct ?? 0;
  const tone = v >= 75 ? "good" : v >= 50 ? "warn" : "danger";
  return (
    <span className="okas-track" data-tone={tone} style={{ height: 6 }}>
      <i style={{ width: `${Math.max(2, v)}%` }} />
    </span>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "good" | "danger" }) {
  return (
    <div>
      <p className="okas-hint">{label}</p>
      <p className="okas-rowline-v" data-tone={tone} style={{ fontSize: 14 }}>{value}</p>
    </div>
  );
}

function StudentCard({ data }: { data: StudentProgress }) {
  const s = data.summary;
  return (
    <div className="okas-note">
      <div
        style={{
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(88px, 1fr))", gap: 12,
        }}
      >
        <Metric label="Tests" value={String(s.tests)} />
        <Metric label="Average" value={s.tests ? `${s.averagePct}% (${s.averageGrade ?? "—"})` : "—"} />
        <Metric label="Last" value={s.lastPct == null ? "—" : `${s.lastPct}%`} />
        <Metric
          label="Trend"
          value={s.improvement == null ? "—" : `${s.improvement > 0 ? "+" : ""}${s.improvement} pts`}
          tone={s.improvement == null || s.improvement === 0 ? undefined : s.improvement > 0 ? "good" : "danger"}
        />
      </div>

      {data.points.length > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <Spark points={data.points.map((p) => ({ pct: p.pct }))} />
          <span className="okas-hint">last {data.points.length} tests</span>
        </div>
      )}

      {data.mastery.length === 0 ? (
        <p className="okas-hint" style={{ marginTop: 10 }}>No topic-level marks yet, so mastery cannot be calculated.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {data.mastery.map((m) => (
            <li key={m.topicId}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginBottom: 4 }}>
                <span>{m.topic}</span>
                <span className="okas-hint" style={{ fontVariantNumeric: "tabular-nums" }}>{m.masteryPct == null ? "—" : `${m.masteryPct}%`}</span>
              </div>
              <MasteryBar pct={m.masteryPct} />
            </li>
          ))}
        </ul>
      )}

      {data.points.length > 0 && (
        <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
          {data.points.slice(-6).reverse().map((p) => (
            <li
              key={p.testId}
              className="okas-rowline"
              style={{ alignItems: "baseline", borderColor: "var(--ok-line)" }}
            >
              <span>
                {p.title}
                {p.topic && <span className="okas-hint"> · {p.topic}</span>}
              </span>
              <span className="okas-hint" style={{ fontVariantNumeric: "tabular-nums" }}>{p.marks}/{p.maxMarks} · {p.grade ?? "—"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StudentPanel({ id }: { id: number }) {
  const { data, isLoading, isError, error } = useStudentProgress(id);
  if (isLoading) return <p className="okas-hint" style={{ padding: "12px 0" }}>Loading progress…</p>;
  if (isError || !data) return <ErrorNote>{(error as Error)?.message ?? "Could not load progress."}</ErrorNote>;
  return (
    <div style={{ marginTop: 10 }}>
      <StudentCard data={data} />
    </div>
  );
}

export default function ProgressReport() {
  const batches = useBatches("active");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const students = useStudents({ search: "", batchId, enrolled: "active", offset: 0, limit: 200 });
  const list = students.data?.students ?? [];

  return (
    <>
      <PageHead
        eyebrow="Progress"
        title="Class progress"
        sub="Test averages, trend and topic mastery for every active student."
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Select
              id="progress-batch"
              ariaLabel="Filter by batch"
              value={String(batchId ?? "")}
              onChange={(v) => { setBatchId(v ? Number(v) : null); setOpen(null); }}
              width={190}
            >
              <option value="">All batches</option>
              {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            <Pill tone="muted">{list.length} students</Pill>
          </div>
        }
      />

      {students.isLoading ? (
        <Loading rows={4} />
      ) : list.length === 0 ? (
        <Empty title="No active students here yet">Enroll a student into a batch and their marks will show up here.</Empty>
      ) : (
        <div className="okas-card" data-flush="true">
          {list.map((s) => (
            <div key={s.id} style={{ borderBottom: "1px solid var(--ok-line)" }}>
              <button
                type="button"
                onClick={() => setOpen(open === s.id ? null : s.id)}
                className="okas-row"
                style={{
                  width: "100%", background: "none", border: 0, cursor: "pointer",
                  justifyContent: "flex-start", gap: 12, padding: "12px 16px", textAlign: "left",
                }}
              >
                <Av name={s.fullName} id={s.id} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: 600, display: "block" }}>{s.fullName}</span>
                  {s.nickname && <span className="okas-hint">{s.nickname}</span>}
                </span>
                <span className="okas-hint">{open === s.id ? "Hide" : "Progress"}</span>
              </button>
              {open === s.id && (
                <div style={{ padding: "0 16px 14px" }}>
                  <StudentPanel id={s.id} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
