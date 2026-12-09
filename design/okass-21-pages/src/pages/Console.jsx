import React from 'react'
import { Link } from 'react-router-dom'
import { PageHead, Card, Stat, Badge, Progress, Av, Menu, SectionTitle } from '../ui.jsx'
import { RevenueChart, Donut } from '../charts.jsx'
import { IcPlus, IcReceipt, IcUsers, IcCalendar, IcCash, IcArrowR } from '../icons.jsx'
import { COACHING, BATCHES, STUDENTS, REVENUE_MONTHS, COLLECTION_BY_METHOD, ACTIVITY, SCHEDULES, REQUESTS } from '../data.js'

export default function Console() {
  const seatPct = Math.round((COACHING.enrolled / COACHING.seats) * 100)
  const dueCount = STUDENTS.filter((s) => s.due > 0).length
  const pending = REQUESTS.filter((r) => r.status === 'Pending')
  const today = SCHEDULES.filter((s) => s.day.startsWith('Today'))

  return (
    <>
      <PageHead
        eyebrow="Wednesday · 09 December 2026"
        title="Good morning, Rafiul"
        sub="Three batches start before noon. Seven requests are waiting on you and December fees are 86% collected."
      >
        <button className="btn btn-outline">Export month</button>
        <Link to="/enrollment" className="btn btn-primary"><IcPlus size={15} /> Enroll student</Link>
      </PageHead>

      <div className="kpi-hero">
        <div className="kh-top">
          <div>
            <div className="eyebrow">This month at a glance</div>
            <h2>December 2026 · {COACHING.name}</h2>
            <p className="kh-sub">
              Collected BDT 58,400 of 68,000 expected. Attendance is holding at 92% across four batches.
            </p>
          </div>
          <div className="row-wrap">
            <span className="chip on">{COACHING.plan} plan</span>
            <span className="chip">{COACHING.enrolled} / {COACHING.seats} seats</span>
          </div>
        </div>
        <div className="hero-metrics">
          <div className="hero-metric">
            <div className="hm-k">Collected</div>
            <div className="hm-v num">58,400</div>
            <div className="hm-d">+12.4% vs Nov</div>
          </div>
          <div className="hero-metric">
            <div className="hm-k">Outstanding</div>
            <div className="hm-v num">9,600</div>
            <div className="hm-d" style={{ color: 'var(--danger)' }}>{dueCount} students due</div>
          </div>
          <div className="hero-metric">
            <div className="hm-k">Attendance</div>
            <div className="hm-v num">92%</div>
            <div className="hm-d">Last 30 days</div>
          </div>
          <div className="hero-metric">
            <div className="hm-k">Seats used</div>
            <div className="hm-v num">{seatPct}%</div>
            <div className="hm-d">{COACHING.seats - COACHING.enrolled} left on {COACHING.plan}</div>
          </div>
        </div>
      </div>

      <div className="stat-row">
        <Stat label="Active batches" value={BATCHES.filter((b) => b.status === 'active').length} foot={`${BATCHES.length} total`} icon={<IcUsers size={14} />} />
        <Stat label="Students enrolled" value={COACHING.enrolled} foot={`capacity ${COACHING.seats}`} icon={<IcUsers size={14} />} accent />
        <Stat label="Classes today" value={today.length} foot="first at 7:30 AM" icon={<IcCalendar size={14} />} />
        <Stat label="Requests pending" value={pending.length} foot="needs approval" icon={<IcReceipt size={14} />} />
      </div>

      <div className="split-2">
        <Card
          title="Collection trend"
          sub="Collected vs expected, last six months"
          actions={<Link to="/revenue" className="btn btn-ghost btn-sm">Revenue <IcArrowR size={13} /></Link>}
        >
          <RevenueChart data={REVENUE_MONTHS} />
        </Card>

        <Card title="Activity" sub="Live workspace feed" actions={<span className="live-dot" />}>
          {ACTIVITY.map((a) => (
            <div className="feed-row" key={a.id}>
              <span className={`feed-dot ${a.tone}`} />
              <div>
                <div className="feed-t">{a.t}</div>
                <div className="feed-s">{a.s}</div>
              </div>
              <span className="feed-time">{a.time}</span>
            </div>
          ))}
        </Card>
      </div>

      <div className="split-2" style={{ marginTop: 16 }}>
        <Card
          title="Batches"
          sub="Every batch with its fill rate and attendance"
          actions={<Link to="/batches" className="btn btn-ghost btn-sm">All batches <IcArrowR size={13} /></Link>}
          bodyPad={false}
        >
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Batch</th>
                  <th className="right">Students</th>
                  <th className="right">Fee collection</th>
                  <th className="right">Attendance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {BATCHES.map((b) => (
                  <tr key={b.id} className="clickable">
                    <td>
                      <div className="row-strong">{b.name}</div>
                      <div className="t-sub">{b.code} · {b.schedule}</div>
                    </td>
                    <td className="right num">{b.students}/{b.capacity}</td>
                    <td className="right">
                      <div style={{ minWidth: 96 }}>
                        <Progress value={b.collected} tone="green" height={6} />
                        <div className="t-sub" style={{ marginTop: 4 }}>{b.collected}%</div>
                      </div>
                    </td>
                    <td className="right num">{b.attendance}%</td>
                    <td className="right">
                      <Link to={`/batches/${b.id}`} className="btn btn-ghost btn-sm">Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="stack-16">
          <Card title="Today's classes" sub="3 sessions">
            {today.map((s) => (
              <div className="feed-row" key={s.id}>
                <span className="sched-time">
                  <b className="num">{s.time}</b>
                  <span>{s.dur}</span>
                </span>
                <div style={{ marginLeft: 4 }}>
                  <div className="feed-t">{s.batch}</div>
                  <div className="feed-s">{s.topic} · {s.room}</div>
                </div>
              </div>
            ))}
            <Link to="/schedules" className="btn btn-outline btn-sm btn-block" style={{ marginTop: 12 }}>
              Full weekly schedule
            </Link>
          </Card>

          <Card title="Needs your decision" sub={`${pending.length} open requests`}>
            {pending.slice(0, 3).map((r) => (
              <div className="feed-row" key={r.id}>
                <span className="feed-dot sand" />
                <div>
                  <div className="feed-t">{r.type} · {r.student}</div>
                  <div className="feed-s">{r.detail}</div>
                </div>
              </div>
            ))}
            <Link to="/requests" className="btn btn-outline btn-sm btn-block" style={{ marginTop: 12 }}>
              Review requests
            </Link>
          </Card>
        </div>
      </div>

      <div className="split-3" style={{ marginTop: 16 }}>
        <Card title="Collection by method" sub="December">
          <Donut data={COLLECTION_BY_METHOD} centerLabel="Collected" centerValue="58.4k" />
        </Card>
        <Card title="Seat usage" sub={`${COACHING.plan} plan`}>
          <div className="spread" style={{ marginBottom: 10 }}>
            <span className="muted">Enrolled</span>
            <b className="num">{COACHING.enrolled} / {COACHING.seats}</b>
          </div>
          <Progress value={seatPct} tone="sand" height={10} />
          <p className="small muted mt-s">
            You are {COACHING.seats - COACHING.enrolled} students away from the Lite cap. Moving to Go lifts the
            cap to 50 and adds monthly reporting.
          </p>
          <Link to="/plans" className="btn btn-soft btn-sm btn-block mt">Compare plans</Link>
        </Card>
        <Card title="Quick actions" sub="Everyday tasks">
          <div className="stack-12">
            <Link to="/attendance" className="btn btn-outline btn-block">Take today's attendance</Link>
            <Link to="/payments" className="btn btn-outline btn-block">Record a payment</Link>
            <Link to="/notes" className="btn btn-outline btn-block">Upload class notes</Link>
            <Link to="/requests" className="btn btn-outline btn-block">Approve a backup class</Link>
          </div>
        </Card>
      </div>
    </>
  )
}
