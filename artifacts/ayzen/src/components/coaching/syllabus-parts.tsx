import type { Pace } from "@ayzen/coaching-core";
import type { ProgressSummary } from "@/lib/coaching-syllabus-api";
import { Pill } from "@/components/coaching/okas/ui";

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

const PACE_TONE: Record<Pace, "good" | "warn" | "muted"> = {
  ahead: "good", on_track: "good", behind: "warn", unscheduled: "muted", empty: "muted",
};

export function PaceBadge({ progress }: { progress: Pick<ProgressSummary, "pace" | "aheadClasses"> }) {
  return <Pill tone={PACE_TONE[progress.pace]}>{paceLabel(progress)}</Pill>;
}

/** Filled bar = taught so far. The thin tick = where the plan says you should be by now. */
export function ProgressBar({ pct, expectedPct, label }: { pct: number; expectedPct?: number | null; label: string }) {
  const v = Math.min(100, Math.max(0, pct));
  const exp = expectedPct == null ? null : Math.min(100, Math.max(0, expectedPct));
  return (
    <span
      className="okas-track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
    >
      <i style={{ width: `${v}%` }} />
      {exp != null && (
        <b
          className="okas-track-tick"
          style={{ left: `calc(${exp}% - 1px)` }}
          title={`Planned by today: ${Math.round(exp)}%`}
        />
      )}
    </span>
  );
}

export const fmtDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
