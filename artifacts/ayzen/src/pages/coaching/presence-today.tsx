import { Link } from "wouter";
import { formatTime12 } from "@ayzen/coaching-core";
import { fmtDate } from "@/components/coaching/syllabus-parts";
import { usePresenceToday, type PresenceBatch } from "@/lib/coaching-presence-api";

function Card({ b }: { b: PresenceBatch }) {
  const done = b.enrolled > 0 && b.marked >= b.enrolled;
  return (
    <li className="space-y-2 rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">{b.name}</h2>
          <p className="text-sm text-muted-foreground">{b.subject} · {b.classLevel}</p>
        </div>
        <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs">
          {b.sessionStatus === "cancelled" ? "Cancelled" : b.classToday ? `Class ${formatTime12(b.startTime)}` : "No class today"}
        </span>
      </div>
      {b.enrolled === 0 ? (
        <p className="text-sm text-muted-foreground">No students enrolled yet.</p>
      ) : b.marked === 0 ? (
        <p className="text-sm text-muted-foreground">Attendance not taken · {b.enrolled} students</p>
      ) : (
        <p className="text-sm">
          {b.marked} of {b.enrolled} marked · <strong>{b.present}</strong> present · <strong>{b.absent}</strong> absent · <strong>{b.late}</strong> late
          {done && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Done</span>}
        </p>
      )}
      {b.sessionStatus !== "cancelled" && b.enrolled > 0 && (
        <Link href={`/coaching/presence/batch/${b.id}`} className="inline-block rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
          {b.marked === 0 ? "Take attendance" : "Open attendance"}
        </Link>
      )}
    </li>
  );
}

export default function PresenceToday() {
  const { data, isLoading, isError, refetch } = usePresenceToday();
  const sorted = data ? [...data.batches].sort((a, b) => Number(b.classToday) - Number(a.classToday) || a.startTime.localeCompare(b.startTime)) : [];
  return (
    <div className="space-y-4">
      {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {isError && <p className="text-sm text-red-500">Could not load today's classes. <button className="underline" onClick={() => refetch()}>Retry</button></p>}
      {data && (
        <>
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-sm font-medium">{fmtDate(data.today)}</p>
            {data.pendingAlerts > 0 && (
              <p className="text-xs text-muted-foreground">{data.pendingAlerts} guardian {data.pendingAlerts === 1 ? "alert" : "alerts"} waiting (sent once WhatsApp is connected)</p>
            )}
          </div>
          {sorted.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
              No active batches. <Link href="/coaching/batches/new" className="underline">Create a batch</Link> first.
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">{sorted.map((b) => <Card key={b.id} b={b} />)}</ul>
          )}
        </>
      )}
    </div>
  );
}
