import React, { useState } from 'react'
import { PageHead, Card, Badge, Notice, Progress, Av, Tabs, useToast, SearchInput } from '../ui.jsx'
import { Heatmap } from '../charts.jsx'
import { IcCheck, IcDownload, IcCalendar } from '../icons.jsx'
import { STUDENTS, HEAT_DATA, ATTENDANCE_DAYS, BATCHES } from '../data.js'

export default function Attendance() {
  const [tab, setTab] = useState('Sat 07 Dec')
  const [q, setQ] = useState('')
  const [marks, setMarks] = useState({})
  const toast = useToast()
  const roster = STUDENTS.filter((s) => s.batchId === 'b1').length ? STUDENTS.filter((s) => s.batchId === 'b1') : STUDENTS
  const list = roster.filter((s) => s.name.toLowerCase().includes(q.toLowerCase()))
  const absent = Object.values(marks).filter((v) => v === 'Absent').length
  const present = list.length - absent

  const set = (id, v) => setMarks((m) => ({ ...m, [id]: v }))

  return (
    <>
      <PageHead
        eyebrow="Batch · HSC 2026 Physics — Morning"
        title="Attendance"
        sub="Everyone is marked present when you open a class. Tap only the students who are absent or late."
      >
        <button className="btn btn-outline btn-sm"><IcDownload size={14} /> Export register</button>
        <button className="btn btn-primary btn-sm" onClick={() => toast('Attendance saved · 24 students')}><IcCheck size={14} /> Save attendance</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat"><div className="st-label"><span>Session</span></div><div className="st-val" style={{ fontSize: 18 }}>Sat 07 Dec</div><div className="st-foot"><span>7:30 AM · Room 201</span></div></div>
        <div className="stat"><div className="st-label"><span>Marked present</span></div><div className="st-val num">{present}</div><div className="st-foot"><span>of {list.length} enrolled</span></div></div>
        <div className="stat"><div className="st-label"><span>Absent</span></div><div className="st-val num">{absent}</div><div className="st-foot"><span>SMS sent to guardian</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Batch average</span></div><div className="st-val num">92<small>%</small></div><div className="st-foot"><span className="trend" data-up="true">▲ 3.2%</span><span>this month</span></div></div>
      </div>

      <Notice tone="green" title="Default all-present">
        Nothing to do for a full class. Change a row only when a student is away, late, or on an approved pre-absence.
      </Notice>

      <div className="att-toolbar mt">
        <Tabs items={['Sat 07 Dec', 'Thu 05 Dec', 'Tue 03 Dec', 'Sat 30 Nov']} value={tab} onChange={setTab} />
        <div className="flex-1" />
        <SearchInput value={q} onChange={setQ} placeholder="Find a student" />
      </div>

      <div className="grid split-2 mt">
        <Card title="Register" sub={`${list.length} students · ${tab}`} bodyPad={false}>
          <div className="att-list" style={{ padding: '4px 16px 14px' }}>
            {list.map((s) => {
              const v = marks[s.id] || 'Present'
              return (
                <div className="att-row" key={s.id}>
                  <Av initials={s.initials} size="sm" tone={s.tone} />
                  <div className="flex-1">
                    <div className="att-name">{s.name}</div>
                    <div className="att-roll">{s.roll} · {s.attendance}% overall</div>
                  </div>
                  <div className="seg">
                    <button className={v === 'Present' ? 'on-p' : ''} onClick={() => set(s.id, 'Present')}>Present</button>
                    <button className={v === 'Absent' ? 'on-a' : ''} onClick={() => set(s.id, 'Absent')}>Absent</button>
                    <button className={v === 'Late' ? 'on-l' : ''} onClick={() => set(s.id, 'Late')}>Late</button>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        <div className="stack">
          <Card title="Turnup by week" sub="Last 11 weeks, four class days">
            <Heatmap data={HEAT_DATA} days={ATTENDANCE_DAYS.slice(0, 4)} />
          </Card>
          <Card title="Batch comparison" sub="Average attendance this month">
            {BATCHES.map((b) => (
              <div className="list-row" key={b.id}>
                <div className="flex-1">
                  <div className="lr-t">{b.name}</div>
                  <div className="lr-s">{b.students} students</div>
                </div>
                <Progress value={b.attendance} height={7} />
                <b className="num small">{b.attendance}%</b>
              </div>
            ))}
          </Card>
          <Card title="Pre-absences today" sub="Approved before class started">
            <div className="row-wrap">
              <Badge tone="sand" dot>1 approved</Badge>
              <Badge tone="neutral">Backup class offered</Badge>
            </div>
            <p className="small muted mt-s">Ayesha Rahman is on an approved family trip. Her seat is held and a backup class is scheduled for Friday.</p>
          </Card>
        </div>
      </div>
    </>
  )
}
