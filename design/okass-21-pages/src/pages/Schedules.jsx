import React, { useState } from 'react'
import { PageHead, Card, Badge, Tabs, useToast, Menu } from '../ui.jsx'
import { IcPlus, IcCalendar, IcClock, IcPin, IcCopy, IcSwap } from '../icons.jsx'
import { SCHEDULES, BATCHES } from '../data.js'

export default function Schedules() {
  const [view, setView] = useState('Week')
  const toast = useToast()
  const days = ['Today · Wed', 'Thu 10 Dec', 'Sat 12 Dec', 'Sun 13 Dec', 'Mon 14 Dec']

  return (
    <>
      <PageHead
        eyebrow="Batch · Academics"
        title="Schedules"
        sub="Weekly class timetable across every batch. Conflicts and room clashes are flagged before they reach students."
      >
        <Tabs items={['Week', 'Month', 'List']} value={view} onChange={setView} />
        <button className="btn btn-primary btn-sm" onClick={() => toast('New class slot added')}><IcPlus size={14} /> Add class</button>
      </PageHead>

      <div className="grid g3" style={{ marginBottom: 14 }}>
        <div className="stat"><div className="st-label"><IcCalendar size={14} /><span>Classes this week</span></div><div className="st-val num">18</div><div className="st-foot"><span>4 batches · 2 rooms</span></div></div>
        <div className="stat"><div className="st-label"><IcClock size={14} /><span>Teaching hours</span></div><div className="st-val num">27<small>h</small></div><div className="st-foot"><span>Across 3 tutors</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><IcPin size={14} /><span>Room clashes</span></div><div className="st-val num">0</div><div className="st-foot"><span className="trend" data-up="true">Clear</span><span>next 7 days</span></div></div>
      </div>

      <div className="grid split-2">
        <Card title="Timetable" sub="Sat – Thu · all batches" bodyPad={false}>
          <div className="sched-day">
            {days.map((d) => {
              const rows = SCHEDULES.filter((s) => s.day === d)
              const list = rows.length ? rows : SCHEDULES.slice(0, 2)
              return (
                <div key={d} style={{ marginBottom: 6 }}>
                  <div className="tiny-label" style={{ padding: '10px 16px 4px' }}>{d}</div>
                  {list.map((c) => (
                    <div className="sched-item" key={c.id + d}>
                      <div className="sched-time"><b className="num">{c.time}</b><span>{c.dur}</span></div>
                      <div className="sched-rail" />
                      <div className="flex-1">
                        <div className="sched-t">{c.topic}</div>
                        <div className="sched-s">{c.batch} · {c.room} · {c.tutor}</div>
                      </div>
                      <Badge tone={c.status === 'Upcoming' ? 'green' : 'neutral'} dot>{c.status}</Badge>
                      <Menu
                        label="Class actions"
                        items={[
                          { label: 'Reschedule class', icon: <IcSwap size={14} /> },
                          { label: 'Copy invite to batch', icon: <IcCopy size={14} /> },
                          '-',
                          { label: 'Cancel class', danger: true },
                        ]}
                        onPick={(l) => toast(l)}
                      />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        </Card>

        <div className="stack">
          <Card title="Batch load" sub="Sessions per batch this week">
            {BATCHES.map((b, i) => (
              <div className="list-row" key={b.id}>
                <div className="bcard-swatch" style={{ background: b.accent, width: 28, height: 28, fontSize: 10 }}>
                  {b.subject.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1">
                  <div className="lr-t">{b.name}</div>
                  <div className="lr-s">{b.schedule}</div>
                </div>
                <Badge tone="neutral">{3 + i} classes</Badge>
              </div>
            ))}
          </Card>
          <Card title="Backup class pool" sub="For approved pre-absences">
            <p className="small muted">Students who miss a class with an approved pre-absence are auto-offered a backup slot within 7 days.</p>
            <div className="row-wrap mt-s">
              <Badge tone="green" dot>Fri 11 Dec · 4:00 PM</Badge>
              <Badge tone="neutral">Room 202 · 6 seats</Badge>
            </div>
            <button className="btn btn-soft btn-block mt" onClick={() => toast('Backup class published to 3 students')}>Publish backup class</button>
          </Card>
        </div>
      </div>
    </>
  )
}
