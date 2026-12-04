import { Link } from "wouter";
import { formatTime12 } from "@ayzen/coaching-core";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { Empty, ErrorNote, Loading, PageHead, Pill, Ring } from "@/components/coaching/okas/ui";
import { usePresenceToday, type PresenceBatch } from "@/lib/coaching-presence-api";

function BatchCard({ b }: { b: PresenceBatch }) {
  const done = b.enrolled > 0 && b.marked >= b.enrolled;
  const pct = b.enrolled ? (b.marked / b.enrolled) * 100 : 0;
  return (
    <li className="okas-card" data-flush="true">
      <div className="okas-card-head">
        <div style={{ minWidth: 0 }}>
          <div className="okas-card-title">{b.name}</div>
          <div className="okas-card-sub">{b.subject} · {b.classLevel}</div>
        </div>
        <div className="okas-card-head-right">
          {b.sessionStatus === "cancelled"
            ? <Pill tone="danger">Cancelled</Pill>
            : b.classToday ? <Pill tone="good" dot>{formatTime12(b.startTime)}</Pill> : <Pill tone="muted">No class today</Pill>}
        </div>
      </div>
      <div className="okas-card-body">
        {b.enrolled === 0 ? (
          <p className="okas-sub">No students enrolled yet.</p>
        ) : b.marked === 0 ? (
          <p className="okas-sub">{b.enrolled} students · attendance not taken</p>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <Ring pct={pct} size="sm" label={`${b.marked}/${b.enrolled}`} />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Pill tone="good">{b.present} present</Pill>
              <Pill tone="danger">{b.absent} absent</Pill>
              <Pill tone="warn">{b.late} late</Pill>
              {done && <Pill tone="violet">Done</Pill>}
            </div>
          </div>
        )}
        {b.sessionStatus !== "cancelled" && b.enrolled > 0 && (
          <Link
            href={`/coaching/presence/batch/${b.id}`}
            className="okas-btn"
            data-size="sm"
            style={{ marginTop: 12, display: "inline-flex" }}
          >
            {b.marked === 0 ? "Take attendance" : "Open attendance"}
          </Link>
        )}
      </div>
    </li>
  );
}

export default function PresenceToday() {
  const { data, isLoading, isError, refetch } = usePresenceToday();
  const sorted = data
    ? [...data.batches].sort((a, b) => Number(b.classToday) - Number(a.classToday) || a.startTime.localeCompare(b.startTime))
    : [];
  return (
    <>
      <PageHead
        eyebrow="Attendance"
        title="Today's classes"
        sub={data ? fmtDate(data.today) : "Loading the class list"}
        actions={
          data && data.pendingAlerts > 0
            ? <Pill tone="warn">{data.pendingAlerts} guardian {data.pendingAlerts === 1 ? "alert" : "alerts"} queued</Pill>
            : undefined
        }
      />
      {isLoading && <Loading rows={4} />}
      {isError && <ErrorNote onRetry={() => refetch()}>Could not load today's classes.</ErrorNote>}
      {data && (sorted.length === 0 ? (
        <Empty
          title="No active batches"
          action={<Link href="/coaching/batches/new" className="okas-btn" data-size="sm">Create a batch</Link>}
        >
          Create a batch to start taking attendance.
        </Empty>
      ) : (
        <ul className="okas-grid" style={{ listStyle: "none", margin: 0, padding: 0, gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))" }}>
          {sorted.map((b) => <BatchCard key={b.id} b={b} />)}
        </ul>
      ))}
    </>
  );
}
