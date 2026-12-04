import { useState } from "react";
import { Link } from "wouter";
import {
  AlertTriangle, ArrowUpRight, CalendarDays, CheckCircle2, ClipboardCheck, CreditCard,
  MessageSquareWarning, Plus, TrendingDown, Users, Wallet,
} from "lucide-react";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
import { usePresenceToday } from "@/lib/coaching-presence-api";
import { useBatches } from "@/lib/coaching-api";
import { taka } from "@/components/coaching/payment-parts";
import {
  Av, Bar, BarRow, Card, Empty, ErrorNote, Loading, PageHead, Pill, Ring, Seg, Spark, Stat, dayMonth,
} from "@/components/coaching/okas/ui";

/** Console — the day-first dashboard: money, register, classes, tests and who needs a nudge. */

function dayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Dhaka" });
}

function CollectionsChart({ series }: { series: { day: string; collected: number }[] }) {
  const max = Math.max(1, ...series.map((s) => s.collected));
  const total = series.reduce((sum, s) => sum + s.collected, 0);
  return (
    <Card title="Collections" sub={`${taka(total)} in this window`} right={<span className="okas-term">{series.length} days</span>}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 96 }} role="img" aria-label="Daily collections">
        {series.map((s) => (
          <div key={s.day} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }} title={`${dayLabel(s.day)}: ${taka(s.collected)}`}>
            <div
              style={{
                height: `${Math.max(s.collected > 0 ? 4 : 1.5, (s.collected / max) * 100)}%`,
                borderRadius: "3px 3px 0 0",
                background: s.collected > 0 ? "linear-gradient(180deg,var(--ok-accent),rgba(47,227,196,0.35))" : "rgba(255,255,255,0.06)",
              }}
            />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10, color: "var(--ok-muted)" }}>
        <span>{series.length ? dayLabel(series[0].day) : ""}</span>
        <span>{series.length ? dayLabel(series[series.length - 1].day) : ""}</span>
      </div>
    </Card>
  );
}

function AttendanceChart({ series }: { series: { day: string; attendancePct: number | null }[] }) {
  const pts = series.filter((s) => s.attendancePct != null).map((s, i) => ({ ...s, x: i }));
  const w = 100;
  const h = 40;
  const denom = Math.max(1, pts.length - 1);
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${(p.x / denom) * w} ${h - ((p.attendancePct as number) / 100) * h}`).join(" ");
  const area = pts.length ? `${path} L ${w} ${h} L 0 ${h} Z` : "";
  const latest = pts.length ? pts[pts.length - 1].attendancePct : null;
  return (
    <Card
      title="Attendance trend"
      sub={latest == null ? "no class marked yet" : `${latest}% present on the last class day`}
      right={<span className="okas-pill" data-tone={latest != null && latest >= 80 ? "good" : "warn"}>{latest == null ? "—" : `${latest}%`}</span>}
    >
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height: 92, width: "100%" }} role="img" aria-label="Attendance percentage per class day">
        <defs>
          <linearGradient id="okas-att-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(47,227,196,0.35)" />
            <stop offset="100%" stopColor="rgba(47,227,196,0)" />
          </linearGradient>
        </defs>
        <line x1="0" y1={h / 2} x2={w} y2={h / 2} stroke="rgba(255,255,255,0.09)" strokeWidth="0.4" strokeDasharray="2 2" />
        {area && <path d={area} fill="url(#okas-att-fill)" />}
        {path && <path d={path} fill="none" stroke="var(--ok-accent)" strokeWidth="1.1" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />}
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 10, color: "var(--ok-muted)" }}>
        <span>{series.length ? dayLabel(series[0].day) : ""}</span>
        <span>{series.length ? dayLabel(series[series.length - 1].day) : ""}</span>
      </div>
    </Card>
  );
}

export default function ConsoleDashboard() {
  const [days, setDays] = useState(14);
  const { data, isLoading, isError, error, refetch } = useConsoleSummary(days);
  const presence = usePresenceToday();
  const batches = useBatches("active");

  if (isLoading) {
    return (
      <>
        <PageHead eyebrow="Workspace" title="Console" />
        <Loading rows={5} />
      </>
    );
  }
  if (isError || !data) {
    return (
      <>
        <PageHead eyebrow="Workspace" title="Console" />
        <ErrorNote onRetry={() => void refetch()}>{(error as Error)?.message ?? "Could not load the dashboard."}</ErrorNote>
      </>
    );
  }

  const att = data.attendance;
  const msg = data.messages;
  const money = data.money;
  const todayClasses = presence.data?.batches.filter((b) => b.classToday) ?? [];
  const unmarkedClasses = todayClasses.filter((b) => b.marked < b.enrolled);
  const collectedSpark = data.series.map((s) => s.collected);
  const attSpark = data.series.map((s) => s.attendancePct ?? 0);

  return (
    <>
      <PageHead
        eyebrow={
          <>
            <span>{data.workspace.name}</span>
            <span data-sep>·</span>
            <span>{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Dhaka" })}</span>
          </>
        }
        title="Console"
        sub={`${data.counts.students} students in ${data.counts.activeBatches} active batches${data.counts.newStudentsThisMonth > 0 ? ` · ${data.counts.newStudentsThisMonth} joined this month` : ""}`}
        actions={
          <>
            <Seg options={[{ key: "14", label: "14d" }, { key: "30", label: "30d" }, { key: "60", label: "60d" }]} value={String(days)} onChange={(v) => setDays(Number(v))} />
            <Link href="/coaching/m/attendance" className="okas-btn">
              <ClipboardCheck /> Take register
            </Link>
            <Link href="/coaching/students/new" className="okas-btn" data-variant="primary">
              <Plus /> Enroll student
            </Link>
          </>
        }
      />

      <div className="okas-grid" data-cols="4">
        <Stat
          label="Collected this month"
          value={taka(money.collectedThisMonth)}
          tone="violet"
          href="/coaching/payments/invoices"
          hint={<><Spark values={collectedSpark} /> <span>{money.openInvoices} open invoices</span></>}
        />
        <Stat
          label="Dues outstanding"
          value={taka(money.duesTotal)}
          tone={money.overdueCount > 0 ? "danger" : undefined}
          href="/coaching/payments/due"
          hint={
            money.overdueCount > 0
              ? <><Pill tone="danger" dot>{money.overdueCount} overdue</Pill></>
              : <Pill tone="good" dot>none overdue</Pill>
          }
        />
        <Stat
          label="Attendance"
          value={att.presentPct == null ? "—" : `${att.presentPct}%`}
          tone="accent"
          href="/coaching/presence/report"
          hint={<><Spark values={attSpark} /> <span>{att.marked ? `${att.present} present · ${att.late} late · ${att.absent} absent` : "nothing marked yet"}</span></>}
        />
        <Stat
          label="Tests this month"
          value={String(data.tests.thisMonth)}
          href="/coaching/students/tests"
          hint={data.tests.averagePct == null ? <span>no marks entered yet</span> : <span>class average {data.tests.averagePct}%</span>}
        />
      </div>

      <div className="okas-split">
        <Card
          title="Today's classes"
          sub={presence.data ? `Register state for ${dayMonth(presence.data.today)}${unmarkedClasses.length ? ` · ${unmarkedClasses.length} not finished` : ""}` : "loading register…"}
          right={<Link href="/coaching/calendar" className="okas-link">Week view <ArrowUpRight size={12} /></Link>}
        >
          {presence.isError ? (
            <ErrorNote onRetry={() => void presence.refetch()}>Register could not load.</ErrorNote>
          ) : todayClasses.length === 0 ? (
            <Empty title="No class scheduled today" action={<Link href="/coaching/calendar" className="okas-btn" data-size="sm">Open class calendar</Link>}>
              Check the weekly calendar to see the next session.
            </Empty>
          ) : (
            <div className="okas-list">
              {todayClasses.map((b) => {
                const pct = b.enrolled ? (b.marked / b.enrolled) * 100 : 0;
                const done = b.marked >= b.enrolled && b.enrolled > 0;
                return (
                  <div key={b.id} className="okas-list-row">
                    <div className="okas-alert-icon" data-tone={done ? "good" : "warn"}>
                      {done ? <CheckCircle2 /> : <ClipboardCheck />}
                    </div>
                    <div className="okas-list-main">
                      <div className="okas-list-title">
                        {b.name} <span style={{ color: "var(--ok-muted)", fontWeight: 400 }}>· {b.startTime}–{b.endTime}</span>
                      </div>
                      <div className="okas-list-sub">
                        {b.enrolled} enrolled · {b.marked} marked · {b.present}P / {b.late}L / {b.absent}A
                      </div>
                    </div>
                    <div className="okas-list-end" style={{ minWidth: 132 }}>
                      <Bar pct={pct} tone={done ? undefined : "warn"} />
                      {done ? (
                        <Pill tone="good">Done</Pill>
                      ) : (
                        <Link href={`/coaching/presence/batch/${b.id}`} className="okas-btn" data-size="sm" data-variant="primary">Mark</Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Card title="Register" sub="today across all batches">
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Ring pct={att.marked ? ((att.present + att.late) / att.marked) * 100 : 0} label={att.marked ? `${Math.round(((att.present + att.late) / att.marked) * 100)}%` : "—"} />
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
                <BarRow pct={att.marked ? (att.present / att.marked) * 100 : 0} label={`${att.present}P`} />
                <BarRow pct={att.marked ? (att.late / att.marked) * 100 : 0} tone="warn" label={`${att.late}L`} />
                <BarRow pct={att.marked ? (att.absent / att.marked) * 100 : 0} tone="danger" label={`${att.absent}A`} />
              </div>
            </div>
            <div className="okas-legend" style={{ marginTop: 10 }}>
              <span><i style={{ background: "var(--ok-accent)" }} />present</span>
              <span><i style={{ background: "var(--ok-warn)" }} />late</span>
              <span><i style={{ background: "var(--ok-danger)" }} />absent</span>
            </div>
          </Card>
          <Card title="WhatsApp" sub={`${msg.sentLast7Days} sent in the last 7 days`} right={<Link href="/coaching/messages" className="okas-link">Log</Link>}>
            <div className="okas-grid" data-cols="3">
              <div>
                <div className="okas-stat-label">Queued</div>
                <div className="okas-stat-value" style={{ fontSize: 18 }}>{msg.queued}</div>
              </div>
              <div>
                <div className="okas-stat-label">Failed</div>
                <div className="okas-stat-value" data-tone={msg.failed > 0 ? "danger" : undefined} style={{ fontSize: 18 }}>{msg.failed}</div>
              </div>
              <div>
                <div className="okas-stat-label">Skipped</div>
                <div className="okas-stat-value" style={{ fontSize: 18 }}>{msg.skipped}</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <div className="okas-split-right">
        <CollectionsChart series={data.series} />
        <AttendanceChart series={data.series} />
      </div>

      <div className="okas-split">
        <Card title="Needs attention" sub="money and messages waiting on you">
          <div className="okas-list">
            {money.pendingClaims > 0 && (
              <Link href="/coaching/payments/verify" className="okas-list-row" data-clickable="true">
                <div className="okas-alert-icon" data-tone="warn"><Wallet /></div>
                <div className="okas-list-main">
                  <div className="okas-list-title">{money.pendingClaims} payment{money.pendingClaims === 1 ? "" : "s"} to verify</div>
                  <div className="okas-list-sub">{taka(money.pendingClaimsAmount)} claimed by guardians</div>
                </div>
                <div className="okas-list-end"><ArrowUpRight size={14} color="var(--ok-muted)" /></div>
              </Link>
            )}
            {money.overdueCount > 0 && (
              <Link href="/coaching/payments/due" className="okas-list-row" data-clickable="true">
                <div className="okas-alert-icon" data-tone="danger"><CreditCard /></div>
                <div className="okas-list-main">
                  <div className="okas-list-title">{money.overdueCount} overdue invoice{money.overdueCount === 1 ? "" : "s"}</div>
                  <div className="okas-list-sub">{taka(money.duesTotal)} outstanding in total</div>
                </div>
                <div className="okas-list-end"><ArrowUpRight size={14} color="var(--ok-muted)" /></div>
              </Link>
            )}
            {msg.failed > 0 && (
              <Link href="/coaching/messages" className="okas-list-row" data-clickable="true">
                <div className="okas-alert-icon" data-tone="danger"><MessageSquareWarning /></div>
                <div className="okas-list-main">
                  <div className="okas-list-title">{msg.failed} guardian message{msg.failed === 1 ? "" : "s"} failed</div>
                  <div className="okas-list-sub">Retry from the message log</div>
                </div>
                <div className="okas-list-end"><ArrowUpRight size={14} color="var(--ok-muted)" /></div>
              </Link>
            )}
            {unmarkedClasses.length > 0 && (
              <Link href="/coaching/presence" className="okas-list-row" data-clickable="true">
                <div className="okas-alert-icon" data-tone="warn"><ClipboardCheck /></div>
                <div className="okas-list-main">
                  <div className="okas-list-title">{unmarkedClasses.length} class{unmarkedClasses.length === 1 ? "" : "es"} still unmarked</div>
                  <div className="okas-list-sub">{unmarkedClasses.map((b) => b.name).join(", ")}</div>
                </div>
                <div className="okas-list-end"><ArrowUpRight size={14} color="var(--ok-muted)" /></div>
              </Link>
            )}
            {money.pendingClaims === 0 && money.overdueCount === 0 && msg.failed === 0 && unmarkedClasses.length === 0 && (
              <Empty title="All clear">No overdue fees, failed messages or unmarked classes.</Empty>
            )}
          </div>
        </Card>

        <Card title="Most absences" sub="this window" right={<Link href="/coaching/presence/report" className="okas-link">Report</Link>}>
          {data.absences.length === 0 ? (
            <Empty title="No absences recorded">Every marked class has full attendance.</Empty>
          ) : (
            <div className="okas-list">
              {data.absences.slice(0, 6).map((a) => {
                const pct = a.marked ? (a.absences / a.marked) * 100 : 0;
                return (
                  <Link key={a.id} href={`/coaching/students/view/${a.id}`} className="okas-list-row" data-clickable="true">
                    <Av name={a.name} id={a.id} size="sm" />
                    <div className="okas-list-main">
                      <div className="okas-list-title">{a.name}{a.nickname ? <span style={{ color: "var(--ok-muted)", fontWeight: 400 }}> · {a.nickname}</span> : null}</div>
                      <div className="okas-list-sub">{a.absences} of {a.marked} classes missed</div>
                    </div>
                    <div className="okas-list-end">
                      <Bar pct={pct} tone={pct >= 30 ? "danger" : "warn"} />
                      <span className="okas-bar-pct">{Math.round(pct)}%</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Batch health"
        sub="seats filled and monthly fee per active batch"
        right={<Link href="/coaching/batches" className="okas-link">All batches <ArrowUpRight size={12} /></Link>}
      >
        {batches.isLoading ? (
          <Loading rows={3} />
        ) : batches.isError ? (
          <ErrorNote onRetry={() => void batches.refetch()}>Batches could not load.</ErrorNote>
        ) : !batches.data || batches.data.length === 0 ? (
          <Empty title="No active batches" action={<Link href="/coaching/batches/new" className="okas-btn" data-size="sm">Create batch</Link>}>
            Create a batch to start enrolling students.
          </Empty>
        ) : (
          <div className="okas-table-wrap">
            <table className="okas-table">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Schedule</th>
                  <th>Seats</th>
                  <th className="okas-right">Monthly fee</th>
                  <th className="okas-right">Expected / month</th>
                </tr>
              </thead>
              <tbody>
                {batches.data.map((b) => {
                  const fill = b.capacity ? (b.enrolled / b.capacity) * 100 : 0;
                  return (
                    <tr key={b.id}>
                      <td>
                        <div className="okas-name">{b.name}</div>
                        <div className="okas-meta">{b.subject} · {b.classLevel}</div>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                          <CalendarDays size={13} color="var(--ok-muted)" />
                          {b.classDays.length ? b.classDays.join(" ").toUpperCase() : "no days"} · {b.startTime}
                        </div>
                      </td>
                      <td style={{ minWidth: 130 }}>
                        <BarRow pct={fill} tone={fill >= 100 ? "danger" : fill < 50 ? "warn" : undefined} />
                        <div className="okas-meta">{b.enrolled}/{b.capacity} enrolled</div>
                      </td>
                      <td className="okas-right okas-num">{taka(b.monthlyFee)}</td>
                      <td className="okas-right okas-num" style={{ color: "var(--ok-accent)" }}>{taka(b.monthlyFee * b.enrolled)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Link href="/coaching/students" className="okas-btn" data-size="sm"><Users size={13} /> Students</Link>
        <Link href="/coaching/payments" className="okas-btn" data-size="sm"><Wallet size={13} /> Payment batch</Link>
        <Link href="/coaching/guardians" className="okas-btn" data-size="sm"><AlertTriangle size={13} /> Guardians</Link>
        <Link href="/coaching/presence/report" className="okas-btn" data-size="sm"><TrendingDown size={13} /> Absent &amp; late</Link>
      </div>
    </>
  );
}
