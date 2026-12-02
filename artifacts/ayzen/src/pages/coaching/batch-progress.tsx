import { Link } from "wouter";
import { DAY_LABELS, WEEK_DAYS } from "@ayzen/coaching-core";
import { PaceBadge, ProgressBar } from "@/components/coaching/syllabus-parts";
import { useSyllabusOverview, type OverviewBatch } from "@/lib/coaching-syllabus-api";

function todayText(b: OverviewBatch): string | null {
  if (b.todayStatus === "held") return "Today's class: taught";
  if (b.todayStatus === "cancelled") return "Today's class: cancelled";
  if (b.todayIsClassDay) return "Class today: not marked yet";
  return null;
}

function Row({ b }: { b: OverviewBatch }) {
  const p = b.progress;
  const today = todayText(b);
  return (
    <li className="space-y-3 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{b.name}</h2>
          <p className="text-sm text-muted-foreground">{b.subject} · {b.classLevel} · {b.enrolled} students</p>
        </div>
        <PaceBadge progress={p} />
      </div>

      {p.topicsTotal === 0 ? (
        <p className="text-sm text-muted-foreground">No syllabus yet. Add the topics you will teach to start tracking progress.</p>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">{p.pct}% taught</span>
              <span className="text-xs text-muted-foreground">
                {p.expectedPct != null ? `Plan says ${p.expectedPct}% by now` : "No schedule yet"}
              </span>
            </div>
            <ProgressBar pct={p.pct} expectedPct={p.expectedPct} label={`${b.name} syllabus progress`} />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <dt>Topics</dt><dd>{p.topicsDone} of {p.topicsTotal} done</dd>
            <dt>Classes left</dt><dd>{p.remainingClasses} of {p.totalClasses} planned</dd>
            <dt>Next topic</dt><dd>{b.nextTopic ? b.nextTopic.title : "All topics done"}</dd>
          </dl>
        </>
      )}

      <p className="text-xs text-muted-foreground">{WEEK_DAYS.filter((d) => b.classDays.includes(d)).map((d) => DAY_LABELS[d]).join(", ")}{today ? ` · ${today}` : ""}</p>
      <Link href={`/coaching/batches/syllabus/${b.id}`} className="inline-block rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
        {p.topicsTotal === 0 ? "Build syllabus" : "Open syllabus"}
      </Link>
    </li>
  );
}

export default function BatchProgress() {
  const { data, isLoading, isError, refetch } = useSyllabusOverview();
  return (
    <div className="space-y-4">
      {isLoading && <p className="text-sm text-muted-foreground">Loading progress...</p>}
      {isError && <p className="text-sm text-red-500">Could not load progress. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {data && data.batches.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No active batches yet. <Link href="/coaching/batches/new" className="underline">Create a batch</Link> to track its syllabus.
        </div>
      )}
      {data && data.batches.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">Filled bar = taught so far. Thin line = where your plan says you should be today.</p>
          <ul className="grid gap-3 sm:grid-cols-2">{data.batches.map((b) => <Row key={b.id} b={b} />)}</ul>
        </>
      )}
    </div>
  );
}
