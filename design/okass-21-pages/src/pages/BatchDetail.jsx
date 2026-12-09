import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHead, Card, Badge, StatusPill, Progress, Av, Menu, Tabs, Notice, useToast } from '../ui.jsx'
import { IcArrowL, IcUsers, IcCalendar, IcCash, IcEdit, IcTrash, IcSend, IcPlus } from '../icons.jsx'
import { BATCHES, STUDENTS, SCHEDULES, SYLLABUS, TESTS } from '../data.js'

export default function BatchDetail() {
  const { id } = useParams()
  const batch = BATCHES.find((b) => b.id === id) || BATCHES[0]
  const [tab, setTab] = useState('Students')
  const toast = useToast()
  const roster = STUDENTS.filter((s) => s.batchId === batch.id)
  const others = roster.length ? roster : STUDENTS.slice(0, 8)
  const classes = SCHEDULES.filter((s) => s.batch.startsWith(batch.exam))

  return (
    <>
      <div className="row mt-s" style={{ marginBottom: 12 }}>
        <Link to="/batches" className="btn btn-ghost btn-sm"><IcArrowL size={14} /> All batches</Link>
        <span className="tiny-label">Batch · {batch.code}</span>
      </div>

      <div className="detail-head">
        <div className="detail-swatch" style={{ background: batch.accent }}>{batch.subject.slice(0, 2).toUpperCase()}</div>
        <div className="flex-1">
          <div className="row" style={{ gap: 10 }}>
            <h2 style={{ fontSize: 19, fontFamily: 'var(--display)', letterSpacing: '-0.02em' }}>{batch.name}</h2>
            <StatusPill status={batch.status === 'active' ? 'Active' : 'Draft'} />
          </div>
          <div className="detail-meta">
            <span>Code <b>{batch.code}</b></span>
            <span>Tutor <b>{batch.tutor}</b></span>
            <span>Schedule <b>{batch.schedule}</b></span>
            <span>Room <b>{batch.room}</b></span>
            <span>Runs <b>{batch.start} – {batch.ends}</b></span>
            <span>Fee <b className="num">BDT {batch.fee.toLocaleString()}</b></span>
          </div>
        </div>
        <div className="row">
          <button className="btn btn-outline btn-sm" onClick={() => toast('Batch edit form opened')}><IcEdit size={14} /> Edit</button>
          <Menu
            label="Batch actions"
            items={[
              { heading: 'Batch' },
              { label: 'Enroll a student', icon: <IcPlus size={14} /> },
              { label: 'Message the batch', icon: <IcSend size={14} /> },
              '-',
              { label: 'Archive batch', danger: true, icon: <IcTrash size={14} /> },
            ]}
            onPick={(l) => toast(l)}
          />
        </div>
      </div>

      <div className="grid g3 mt">
        <div className="stat"><div className="st-label"><IcUsers size={14} /><span>Enrolled</span></div><div className="st-val num">{batch.students}<small>/{batch.capacity}</small></div><div className="st-foot"><span>{Math.round((batch.students / batch.capacity) * 100)}% of seats filled</span></div></div>
        <div className="stat"><div className="st-label"><IcCalendar size={14} /><span>Attendance</span></div><div className="st-val num">{batch.attendance}<small>%</small></div><div className="st-foot"><span className="trend" data-up="true">▲ 3.2%</span><span>vs last month</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><IcCash size={14} /><span>Fee collected</span></div><div className="st-val num">{batch.collected}<small>%</small></div><div className="st-foot"><span>December cycle</span></div></div>
      </div>

      <div className="mt" />
      <Tabs items={['Students', 'Attendance', 'Schedules', 'Tests', 'Syllabus']} value={tab} onChange={setTab} />

      {tab === 'Students' && (
        <Card
          className="mt"
          title={`Roster · ${others.length} students`}
          sub="Quick view opens the student panel. Full detail opens the student page."
          actions={<button className="btn btn-soft btn-sm" onClick={() => toast('Invite link copied')}>Copy invite link</button>}
          bodyPad={false}
        >
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th>Student</th><th>Roll</th><th>Guardian</th><th>Attendance</th><th>Fee</th><th /></tr>
              </thead>
              <tbody>
                {others.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="row">
                        <Av initials={s.initials} size="sm" tone={s.tone} />
                        <div>
                          <div className="lr-t">{s.name}</div>
                          <div className="lr-s">{s.school}</div>
                        </div>
                      </div>
                    </td>
                    <td className="num">{s.roll}</td>
                    <td>{s.guardian}</td>
                    <td style={{ width: 130 }}>
                      <div className="row" style={{ gap: 8 }}>
                        <Progress value={s.attendance} height={6} />
                        <span className="num small">{s.attendance}%</span>
                      </div>
                    </td>
                    <td><StatusPill status={s.fee === 'Paid' ? 'Paid' : 'Pending'} /></td>
                    <td className="t-right">
                      <Link to={`/students/${s.id}`} className="btn btn-ghost btn-sm">Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'Attendance' && (
        <Card className="mt" title="Recent class attendance" sub="Teacher marks absent only. Everyone else is present by default.">
          <Notice tone="green" title="Default all-present">
            Opening a class marks all {batch.students} students present. Only absences and late arrivals are recorded.
          </Notice>
          <div className="att-list mt">
            {others.slice(0, 6).map((s, i) => (
              <div className="att-row" key={s.id}>
                <Av initials={s.initials} size="sm" tone={s.tone} />
                <div>
                  <div className="att-name">{s.name}</div>
                  <div className="att-roll">{s.roll} · {i % 4 === 0 ? 'Absent 09 Dec' : 'Present'}</div>
                </div>
                <div className="seg">
                  <button className={i % 4 === 0 ? '' : 'on-p'}>Present</button>
                  <button className={i % 4 === 0 ? 'on-a' : ''}>Absent</button>
                  <button>Late</button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'Schedules' && (
        <Card className="mt" title="Class schedule" sub={batch.schedule}>
          <div className="sched-day">
            {classes.map((c) => (
              <div className="sched-item" key={c.id}>
                <div className="sched-time"><b className="num">{c.time}</b><span>{c.dur}</span></div>
                <div className="sched-rail" />
                <div>
                  <div className="sched-t">{c.topic}</div>
                  <div className="sched-s">{c.room} · {c.tutor}</div>
                </div>
                <Badge tone={c.status === 'Upcoming' ? 'green' : 'neutral'} dot>{c.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'Tests' && (
        <Card className="mt" title="Test performance" sub="Average marks by test for this batch" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Test</th><th>Date</th><th>Avg</th><th>High</th><th>Low</th><th>Appeared</th><th>Status</th></tr></thead>
              <tbody>
                {TESTS.map((t) => (
                  <tr key={t.id}>
                    <td>{t.title}</td>
                    <td>{t.date}</td>
                    <td className="num">{t.avg}/{t.marks}</td>
                    <td className="num">{t.high}</td>
                    <td className="num">{t.low}</td>
                    <td className="num">{t.appeared}/{t.total}</td>
                    <td><StatusPill status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'Syllabus' && (
        <Card className="mt" title="Syllabus coverage" sub="Chapter progress shared with students in the portal">
          {SYLLABUS.slice(0, 4).map((c) => (
            <div className="syl-chapter" key={c.id}>
              <div className="syl-head">
                <div className="syl-num">{c.id.replace('ch', '')}</div>
                <div>
                  <div className="syl-title">{c.chapter}</div>
                  <div className="syl-topic">{c.topic}</div>
                </div>
                <Progress value={c.progress} height={7} />
                <span className="num small">{c.done}/{c.classes} classes</span>
              </div>
            </div>
          ))}
        </Card>
      )}
    </>
  )
}
