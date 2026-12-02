import type { Pace } from "@ayzen/coaching-core";
import type { ProgressSummary } from "@/lib/coaching-syllabus-api";

export function paceLabel(p: Pick<ProgressSummary, "pace" | "aheadClasses">): string {
  const n = Math.abs(p.aheadClasses);
  const classes = `${n} ${n === 1 ? "class" : "classes"}`;
  switch (p.pace) {
    case "ahead": return `${classes} ahead of plan`;
    case "behind": return `${classes} behind plan`;
    case "on_track": return "On track";
    case "unscheduled": return "Set a planned start date to track the schedule";
    default: return "No topics yet";
  }
}

const PACE_CLS: Record<Pace, string> = {
  ahead: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  on_track: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  behind: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  unscheduled: "bg-muted text-muted-foreground",
  empty: "bg-muted text-muted-foreground",
};

export function PaceBadge({ progress }: { progress: Pick<ProgressSummary, "pace" | "aheadClasses"> }) {
  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs ${PACE_CLS[progress.pace]}`}>{paceLabel(progress)}</span>;
}

/** Filled bar = taught so far. The thin line = where the plan says you should be by now. */
export function ProgressBar({ pct, expectedPct, label }: { pct: number; expectedPct?: number | null; label: string }) {
  return (
    <div className="relative h-2.5 w-full rounded-full bg-muted" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
      {expectedPct != null && (
        <div className="absolute -top-1 w-0.5 bg-foreground/70" style={{ left: `calc(${Math.min(100, Math.max(0, expectedPct))}% - 1px)`, height: "1.125rem" }}
          title={`Planned by today: ${expectedPct}%`} />
      )}
    </div>
  );
}

export const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
