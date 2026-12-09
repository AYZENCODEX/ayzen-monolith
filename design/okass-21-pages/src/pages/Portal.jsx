import React, { useState } from 'react'
import { Badge, Card, Progress, useToast } from '../ui.jsx'
import { Heatmap } from '../charts.jsx'
import { IcBook, IcCash, IcCalendar, IcNote, IcCheck, IcArrowR, IcBell, IcDownload } from '../icons.jsx'
import { SYLLABUS, HEAT_DATA, ATTENDANCE_DAYS } from '../data.js'

export default function Portal() {
  const [tab, setTab] = useState('Home')
  const toast = useToast()
  const tabs = ['Home', 'Syllabus', 'Fees', 'Notes', 'Attendance']

  return (
    <div className="portal">
      <header className="portal-head">
        <div className="portal-brand">
          <span className="brand-mark">O</span>
          <div>
            <div className="pb-name">Okass</div>
            <div className="pb-sub">Student portal · HSC 2026 Physics</div>
          </div>
        </div>
        <nav className="portal-tabs">
          {tabs.map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <div className="row">
          <button className="icon-btn" aria-label="Notifications" onClick={() => toast('3 new notifications')}><IcBell size={15} /></button>
          <div className="portal-av">AR</div>
        </div>
      </header>

      <div className="portal-body">
        <div className="portal-hero">
          <div>
            <div className="tiny-label">Assalamu alaikum</div>
            <h1 className="portal-name">Ayesha Rahman</h1>
            <div className="small muted">Roll HSC-PHY-26-014 · Next class today 7:30 AM · Room 201</div>
          </div>
          <div className="row">
            <div className="portal-kpi"><b className="num">92%</b><span>Attendance</span></div>
            <div className="portal-kpi"><b className="num">Paid</b><span>December fee</span></div>
            <div className="portal-kpi"><b className="num">7</b><span>Chapters done</span></div>
          </div>
        </div>

        {tab === 'Home' && (
          <div className="grid split-2 mt">
            <div className="stack">
              <Card title="Today" sub="Wednesday 09 December">
                <div className="p-class">
                  <div className="pc-time"><b className="num">7:30</b><span>AM</span></div>
                  <div className="flex-1">
                    <div className="lr-t">Physics · Work, Energy & Power</div>
                    <div className="lr-s">Room 201 · Mahmuda Khatun</div>
                  </div>
                  <Badge tone="green" dot>In 1h</Badge>
                </div>
                <div className="p-class">
                  <div className="pc-time"><b className="num">4:00</b><span>PM</span></div>
                  <div className="flex-1">
                    <div className="lr-t">Backup class · offered to you</div>
                    <div className="lr-s">Room 202 · 6 seats left</div>
                  </div>
                  <button className="btn btn-soft btn-sm" onClick={() => toast('Backup seat confirmed')}>Accept</button>
                </div>
              </Card>
              <Card title="Next test" sub="Dynamics · Weekly Test 04">
                <div className="spread">
                  <div>
                    <div className="lr-t">Saturday 12 December · 8:00 AM</div>
                    <div className="lr-s">Marks 30 · MCQ + written · Room 201</div>
                  </div>
                  <Badge tone="sand">In 3 days</Badge>
                </div>
                <Progress value={72} height={7} tone="sand" />
                <div className="small muted mt-s">72% of the Dynamics syllabus covered in class</div>
              </Card>
            </div>
            <div className="stack">
              <Card title="Syllabus progress" sub="Where the class is right now">
                {SYLLABUS.slice(0, 4).map((c) => (
                  <div className="list-row" key={c.id}>
                    <div className="flex-1">
                      <div className="lr-t">{c.chapter}</div>
                      <div className="lr-s">{c.done}/{c.classes} classes</div>
                    </div>
                    <Progress value={c.progress} height={6} tone={c.status === 'Completed' ? 'green' : 'sand'} />
                  </div>
                ))}
                <button className="btn btn-ghost btn-block mt" onClick={() => setTab('Syllabus')}>See full syllabus <IcArrowR size={13} /></button>
              </Card>
              <Card title="Notices" sub="From your coaching">
                <div className="notice-item"><IcCash size={15} /><div className="flex-1"><div className="lr-t">December fee received</div><div className="lr-s">BDT 2,400 · bKash · receipt sent by SMS</div></div></div>
                <div className="notice-item"><IcNote size={15} /><div className="flex-1"><div className="lr-t">New note uploaded</div><div className="lr-s">Formula sheet · Work & Energy</div></div></div>
                <div className="notice-item"><IcCalendar size={15} /><div className="flex-1"><div className="lr-t">Class shifted</div><div className="lr-s">Sun 14 Dec moved to Room 203</div></div></div>
              </Card>
            </div>
          </div>
        )}

        {tab === 'Syllabus' && (
          <Card className="mt" title="Physics · HSC 2026" sub="Taught and pending, chapter by chapter">
            {SYLLABUS.map((c) => (
              <div className="list-row" key={c.id}>
                <span className="syl-num" data-done={c.status === 'Completed' ? 'true' : 'false'}>
                  {c.status === 'Completed' ? <IcCheck size={12} /> : '·'}
                </span>
                <div className="flex-1">
                  <div className="lr-t">{c.chapter}</div>
                  <div className="lr-s">{c.topic} · {c.classes} classes planned</div>
                </div>
                <Progress value={c.progress} height={6} tone={c.status === 'Completed' ? 'green' : 'sand'} />
                <Badge tone={c.status === 'Completed' ? 'green' : 'sand'}>{c.progress}%</Badge>
              </div>
            ))}
          </Card>
        )}

        {tab === 'Fees' && (
          <div className="grid split-2 mt">
            <Card title="Payments" sub="Your receipt history" bodyPad={false}>
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Month</th><th>Method</th><th className="t-right">Amount</th><th>Status</th></tr></thead>
                  <tbody>
                    {[['December', 'bKash', 2400, 'Paid'], ['November', 'bKash', 2400, 'Paid'], ['October', 'Cash', 2400, 'Paid'], ['September', 'bKash', 2400, 'Paid']].map((r) => (
                      <tr key={r[0]}><td>{r[0]}</td><td><Badge tone="sand">{r[1]}</Badge></td><td className="t-right num"><b>{r[2].toLocaleString()}</b></td><td><Badge tone="green" dot>{r[3]}</Badge></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <Card title="Next payment" sub="January 2027">
              <div className="spread"><span className="small muted">Amount due</span><b className="num">BDT 2,400</b></div>
              <div className="spread mt-s"><span className="small muted">Due date</span><b>01 January 2027</b></div>
              <div className="divider" />
              <div className="tiny-label">Pay by</div>
              <div className="row-wrap mt-s">
                <span className="chip on">bKash 01712-345678</span>
                <span className="chip">Nagad 01890-112233</span>
                <span className="chip">Cash at office</span>
              </div>
              <p className="small muted mt-s">Send the TrxID to the office number and the receipt lands in this portal automatically.</p>
              <button className="btn btn-primary btn-block mt" onClick={() => toast('Receipt download started')}><IcDownload size={14} /> Download last receipt</button>
            </Card>
          </div>
        )}

        {tab === 'Notes' && (
          <Card className="mt" title="Class notes" sub="Shared by your tutors">
            {[['Formula sheet · Work, Energy & Power', 'PDF · 480 KB · 07 Dec'], ['Class notes · Dynamics', 'PDF · 1.1 MB · 01 Dec'], ['Question bank · Term 2', 'PDF · 2.3 MB · 22 Nov'], ['Vectors practice set', 'PDF · 640 KB · 14 Nov']].map(([n, m]) => (
              <div className="list-row" key={n}>
                <IcBook size={15} />
                <div className="flex-1"><div className="lr-t">{n}</div><div className="lr-s">{m}</div></div>
                <button className="btn btn-ghost btn-sm" onClick={() => toast('Download started')}><IcDownload size={13} /> Open</button>
              </div>
            ))}
          </Card>
        )}

        {tab === 'Attendance' && (
          <Card className="mt" title="Your attendance" sub="92% across the term · 4 classes missed">
            <Heatmap data={HEAT_DATA} days={ATTENDANCE_DAYS.slice(0, 4)} />
            <div className="row-wrap mt">
              <Badge tone="green" dot>32 present</Badge>
              <Badge tone="sand">2 excused</Badge>
              <Badge tone="red">2 absent</Badge>
            </div>
            <p className="small muted mt-s">File a pre-absence before 9:00 PM the night before and the seat stays yours.</p>
            <button className="btn btn-soft btn-block mt" onClick={() => toast('Pre-absence form opened')}>Request a pre-absence</button>
          </Card>
        )}
      </div>
    </div>
  )
}
