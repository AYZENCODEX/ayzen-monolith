import { useState } from "react";
import { useBatches } from "@/lib/coaching-api";
import { useStudents } from "@/lib/coaching-students-api";
import { useStudentProgress, type StudentProgress } from "@/lib/coaching-extras-api";

/** Phase 6 — class progress: who is improving, who is slipping, and topic mastery per student. */

function Spark({ points }: { points: { pct: number | null }[] }) {
  const vals = points.map((p) => p.pct).filter((v): v is number => v != null);
  if (vals.length < 2) return <span className="text-xs text-muted-foreground">—</span>;
  const w = 60;
  const h = 18;
  const path = vals.map((v, i) => `${i === 0 ? "M" : "L"} ${(i / (vals.length - 1)) * w} ${h - (v / 100) * h}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-4 w-16" aria-hidden>
      <path d={path} fill="none" className="stroke-sky-500" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function MasteryBar({ pct }: { pct: number | null }) {
  const v = pct ?? 0;
  const tone = v >= 75 ? "bg-emerald-500" : v >= 50 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={`h-full ${tone}`} style={{ width: `${Math.max(2, v)}%` }} />
    </div>
  );
}

function StudentCard({ data }: { data: StudentProgress }) {
  const s = data.summary;
  return (
    <div className="space-y-3 rounded-md border bg-muted/30 p-3">
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">Tests</p><p className="tabular-nums font-medium">{s.tests}</p></div>
        <div><p className="text-xs text-muted-foreground">Average</p><p className="tabular-nums font-medium">{s.tests ? `${s.averagePct}% (${s.averageGrade ?? "—"})` : "—"}</p></div>
        <div><p className="text-xs text-muted-foreground">Last</p><p className="tabular-nums font-medium">{s.lastPct == null ? "—" : `${s.lastPct}%`}</p></div>
        <div>
          <p className="text-xs text-muted-foreground">Trend</p>
          <p className={`tabular-nums font-medium ${s.improvement == null ? "" : s.improvement > 0 ? "text-emerald-600" : s.improvement < 0 ? "text-red-600" : ""}`}>
            {s.improvement == null ? "—" : `${s.improvement > 0 ? "+" : ""}${s.improvement} pts`}
          </p>
        </div>
      </div>

      {data.points.length > 1 && (
        <div className="flex items-center gap-2">
          <Spark points={data.points.map((p) => ({ pct: p.pct }))} />
          <span className="text-xs text-muted-foreground">last {data.points.length} tests</span>
        </div>
      )}

      {data.mastery.length === 0 ? (
        <p className="text-sm text-muted-foreground">No topic-level marks yet, so mastery cannot be calculated.</p>
      ) : (
        <ul className="space-y-1.5">
          {data.mastery.map((m) => (
            <li key={m.topicId} className="text-sm">
              <div className="flex items-baseline justify-between">
                <span>{m.topic}</span>
                <span className="tabular-nums text-muted-foreground">{m.masteryPct == null ? "—" : `${m.masteryPct}%`}</span>
              </div>
              <MasteryBar pct={m.masteryPct} />
            </li>
          ))}
        </ul>
      )}

      {data.points.length > 0 && (
        <ul className="divide-y text-sm">
          {data.points.slice(-6).reverse().map((p) => (
            <li key={p.testId} className="flex items-baseline justify-between py-1">
              <span>
                {p.title}
                {p.topic && <span className="text-muted-foreground"> · {p.topic}</span>}
              </span>
              <span className="tabular-nums text-muted-foreground">{p.marks}/{p.maxMarks} · {p.grade ?? "—"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StudentPanel({ id }: { id: number }) {
  const { data, isLoading, isError, error } = useStudentProgress(id);
  if (isLoading) return <p className="p-3 text-sm text-muted-foreground">Loading progress…</p>;
  if (isError || !data) return <p className="p-3 text-sm text-red-600">{(error as Error)?.message ?? "Could not load progress."}</p>;
  return <div className="mt-2"><StudentCard data={data} /></div>;
}

export default function ProgressReport() {
  const batches = useBatches("active");
  const [batchId, setBatchId] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const students = useStudents({ search: "", batchId, enrolled: "active", offset: 0, limit: 200 });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={batchId ?? ""}
          onChange={(e) => { setBatchId(e.target.value ? Number(e.target.value) : null); setOpen(null); }}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="">All batches</option>
          {(batches.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <span className="text-sm text-muted-foreground">{students.data?.students.length ?? 0} students</span>
      </div>

      {students.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading students…</p>
      ) : (students.data?.students.length ?? 0) === 0 ? (
        <p className="text-sm text-muted-foreground">No active students here yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {students.data!.students.map((s) => (
            <li key={s.id} className="p-3">
              <button onClick={() => setOpen(open === s.id ? null : s.id)} className="flex w-full items-center justify-between gap-2 text-left">
                <span className="font-medium">
                  {s.fullName}
                  {s.nickname && <span className="ml-1 text-sm text-muted-foreground">({s.nickname})</span>}
                </span>
                <span className="text-sm text-muted-foreground">{open === s.id ? "Hide" : "Progress"}</span>
              </button>
              {open === s.id && <StudentPanel id={s.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
