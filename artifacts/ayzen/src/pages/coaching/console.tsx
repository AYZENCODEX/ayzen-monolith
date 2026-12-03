import { useState } from "react";
import { Link } from "wouter";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
import { taka } from "@/components/coaching/payment-parts";

/** Phase 7 — the console: money, attendance, messaging and tests at a glance, with a 14-day trend. */

function Card({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "good" | "warn" }) {
  const color = tone === "warn" ? "text-amber-600 dark:text-amber-400" : tone === "good" ? "text-emerald-600 dark:text-emerald-400" : "";
  return (
    <div className="rounded-lg border p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${color}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
}

/** Collected per day — a bar per day, no chart library. */
function CollectionsChart({ series }: { series: { day: string; collected: number }[] }) {
  const max = Math.max(1, ...series.map((s) => s.collected));
  return (
    <div className="rounded-lg border p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-semibold">Collections</h2>
        <span className="text-xs text-muted-foreground">last {series.length} days</span>
      </div>
      <div className="flex h-32 items-end gap-1" role="img" aria-label="Daily collections">
        {series.map((s) => (
          <div key={s.day} className="group relative flex-1" title={`${dayLabel(s.day)}: ${taka(s.collected)}`}>
            <div
              className="w-full rounded-t bg-emerald-500/70 transition group-hover:bg-emerald-500"
              style={{ height: `${Math.max(s.collected > 0 ? 3 : 0, Math.round((s.collected / max) * 100))}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
        <span>{series.length ? dayLabel(series[0].day) : ""}</span>
        <span>{series.length ? dayLabel(series[series.length - 1].day) : ""}</span>
      </div>
    </div>
  );
}

/** Attendance % per day — a line with dots. */
function AttendanceChart({ series }: { series: { day: string; attendancePct: number | null }[] }) {
  const pts = series.map((s, i) => ({ ...s, x: i }));
  const w = 100;
  const h = 40;
  const path = pts
    .filter((p) => p.attendancePct != null)
    .map((p, i) => `${i === 0 ? "M" : "L"} ${(p.x / Math.max(1, series.length - 1)) * w} ${h - ((p.attendancePct as number) / 100) * h}`)
    .join(" ");
  return (
    <div className="rounded-lg border p-4">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="font-semibold">Attendance</h2>
        <span className="text-xs text-muted-foreground">% present per class day</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="h-32 w-full" role="img" aria-label="Attendance percentage">
        <line x1="0" y1={h / 2} x2={w} y2={h / 2} className="stroke-border" strokeWidth="0.4" strokeDasharray="2 2" />
        {path && <path d={path} fill="none" className="stroke-sky-500" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
        <span>{series.length ? dayLabel(series[0].day) : ""}</span>
        <span>{series.length ? dayLabel(series[series.length - 1].day) : ""}</span>
      </div>
    </div>
  );
}

export default function ConsoleDashboard() {
  const [days, setDays] = useState(14);
  const { data, isLoading, isError, error } = useConsoleSummary(days);

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading dashboard…</p>;
  if (isError || !data) return <p className="text-sm text-red-600">{(error as Error)?.message ?? "Could not load the dashboard."}</p>;

  const att = data.attendance;
  const msg = data.messages;
  const money = data.money;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {data.counts.students} students in {data.counts.activeBatches} active batches
          {data.counts.newStudentsThisMonth > 0 && ` · ${data.counts.newStudentsThisMonth} joined this month`}
        </p>
        <div className="flex gap-1 text-sm">
          {[14, 30, 60].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-md px-2 py-1 ${days === d ? "bg-primary text-primary-foreground" : "border hover:bg-muted"}`}
            >
              {d}d
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card label="Collected this month" value={taka(money.collectedThisMonth)} hint={`${money.openInvoices} invoices still open`} tone="good" />
        <Card
          label="Dues outstanding"
          value={taka(money.duesTotal)}
          hint={money.overdueCount > 0 ? `${money.overdueCount} overdue` : "none overdue"}
          tone={money.overdueCount > 0 ? "warn" : undefined}
        />
        <Card
          label="Attendance"
          value={att.presentPct == null ? "—" : `${att.presentPct}%`}
          hint={att.marked ? `${att.present} present · ${att.late} late · ${att.absent} absent` : "nothing marked yet"}
        />
        <Card
          label="Tests this month"
          value={String(data.tests.thisMonth)}
          hint={data.tests.averagePct == null ? "no marks yet" : `average ${data.tests.averagePct}%`}
        />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <CollectionsChart series={data.series} />
        <AttendanceChart series={data.series} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border p-4">
          <h2 className="font-semibold">WhatsApp</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {msg.queued} queued · {msg.failed} failed · {msg.skipped} skipped · {msg.sentLast7Days} sent in 7 days
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            <Link href="/coaching/messages" className="rounded-md border px-3 py-1.5 hover:bg-muted">Message log</Link>
            {money.pendingClaims > 0 && (
              <Link href="/coaching/payments/verify" className="rounded-md border px-3 py-1.5 hover:bg-muted">
                {money.pendingClaims} payment{money.pendingClaims === 1 ? "" : "s"} to verify ({taka(money.pendingClaimsAmount)})
              </Link>
            )}
          </div>
        </div>

        <div className="rounded-lg border p-4">
          <h2 className="font-semibold">Most absences</h2>
          {data.absences.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No absences recorded in this window.</p>
          ) : (
            <ul className="mt-2 divide-y text-sm">
              {data.absences.map((a) => (
                <li key={a.id} className="flex items-center justify-between py-1.5">
                  <Link href={`/coaching/students/view/${a.id}`} className="hover:underline">
                    {a.name}
                    {a.nickname && <span className="ml-1 text-muted-foreground">({a.nickname})</span>}
                  </Link>
                  <span className="tabular-nums text-muted-foreground">
                    {a.absences}/{a.marked} classes
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
