import { Link } from "wouter";
import { DAY_LABELS, WEEK_DAYS } from "@ayzen/coaching-core";
import { PaceBadge, ProgressBar } from "@/components/coaching/syllabus-parts";
import { Empty, ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";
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
    <div className="okas-card">
      <div className="okas-card-head">
        <div style={{ minWidth: 0 }}>
          <div className="okas-card-title">{b.name}</div>
          <div className="okas-card-sub">{b.subject} · {b.classLevel} · {b.enrolled} students</div>
        </div>
        <PaceBadge progress={p} />
      </div>
      <div className="okas-card-body" style={{ paddingTop: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {p.topicsTotal === 0 ? (
          <p className="okas-hint">No syllabus yet. Add the topics you will teach to start tracking progress.</p>
        ) : (
          <>
            <div>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                <span style={{ fontWeight: 600 }}>{p.pct}% taught</span>
                <span className="okas-hint">{p.expectedPct != null ? `Plan says ${p.expectedPct}% by now` : "No schedule yet"}</span>
              </div>
              <ProgressBar pct={p.pct} expectedPct={p.expectedPct} label={`${b.name} syllabus progress`} />
            </div>
            <div>
              <div className="okas-rowline"><span className="okas-rowline-k">Topics</span><span className="okas-rowline-v">{p.topicsDone} of {p.topicsTotal} done</span></div>
              <div className="okas-rowline"><span className="okas-rowline-k">Classes left</span><span className="okas-rowline-v">{p.remainingClasses} of {p.totalClasses} planned</span></div>
              <div className="okas-rowline"><span className="okas-rowline-k">Next topic</span><span className="okas-rowline-v">{b.nextTopic ? b.nextTopic.title : "All topics done"}</span></div>
            </div>
          </>
        )}
        <p className="okas-hint">
          {WEEK_DAYS.filter((d) => b.classDays.includes(d)).map((d) => DAY_LABELS[d]).join(", ")}{today ? ` · ${today}` : ""}
        </p>
        <div>
          <Link href={`/coaching/batches/syllabus/${b.id}`} className="okas-btn" data-size="sm">
            {p.topicsTotal === 0 ? "Build syllabus" : "Open syllabus"}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function BatchProgress() {
  const { data, isLoading, isError, refetch } = useSyllabusOverview();
  return (
    <>
      <PageHead
        eyebrow="Batches"
        title="Syllabus progress"
        sub="Filled bar is what you have taught. Thin line is where your plan says you should be today."
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {isLoading && <Loading rows={2} />}
        {isError && <ErrorNote onRetry={() => refetch()}>Could not load progress.</ErrorNote>}
        {data && data.batches.length === 0 && (
          <Empty title="No active batches yet" action={<Link href="/coaching/batches/new" className="okas-btn" data-variant="primary">Create a batch</Link>}>
            Create a batch to track its syllabus week by week.
          </Empty>
        )}
        {data && data.batches.length > 0 && (
          <div className="okas-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))" }}>
            {data.batches.map((b) => <Row key={b.id} b={b} />)}
          </div>
        )}
      </div>
    </>
  );
}
