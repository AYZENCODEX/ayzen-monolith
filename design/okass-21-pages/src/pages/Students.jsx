import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead, Card, Badge, Av, Progress, Tabs, SearchInput, useToast, Menu, Modal, Field } from '../ui.jsx'
import { IcPlus, IcSearch, IcDownload, IcFilter, IcUsers, IcSend, IcEdit, IcTrash, IcChevR } from '../icons.jsx'
import { STUDENTS, BATCHES } from '../data.js'

export default function Students() {
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('All')
  const [open, setOpen] = useState(false)
  const [quick, setQuick] = useState(null)
  const toast = useToast()

  const rows = useMemo(() => {
    const base = STUDENTS
    return base.filter((s) => {
      const okQ = (s.name + s.roll + (s.phone || '')).toLowerCase().includes(q.toLowerCase())
      const okT = tab === 'All' || (tab === 'Due' && s.due > 0) || (tab === 'At risk' && s.attendance < 85) || (tab === 'New' && s.joined && s.joined.includes('Nov'))
      return okQ && okT
    })
  }, [q, tab])

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Students"
        sub="Every enrolled student across batches. Open a row for the full record or tap the eye for the quick view panel."
      >
        <SearchInput value={q} onChange={setQ} placeholder="Name, roll or phone" />
        <button className="btn btn-outline btn-sm" onClick={() => toast('Student list exported')}><IcDownload size={14} /> Export</button>
        <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><IcPlus size={14} /> Enroll student</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat" data-accent="true"><div className="st-label"><IcUsers size={14} /><span>Enrolled</span></div><div className="st-val num">32</div><div className="st-foot"><span className="trend" data-up="true">▲ 4</span><span>this month</span></div></div>
        <div className="stat"><div className="st-label"><span>Active today</span></div><div className="st-val num">27</div><div className="st-foot"><span>84% of roster</span></div></div>
        <div className="stat"><div className="st-label"><span>Fee due</span></div><div className="st-val num">4</div><div className="st-foot"><span>BDT 9,600 outstanding</span></div></div>
        <div className="stat"><div className="st-label"><span>At risk</span></div><div className="st-val num">3</div><div className="st-foot"><span>Attendance below 85%</span></div></div>
      </div>

      <div className="att-toolbar mt">
        <Tabs items={['All', 'Due', 'At risk', 'New']} value={tab} onChange={setTab} />
        <div className="flex-1" />
        <span className="small muted">{rows.length} of 32 students</span>
      </div>

      <Card title="Roster" sub="Sorted by roll" bodyPad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Student</th><th>Batch</th><th>Roll</th><th>Attendance</th><th>Fee</th><th>Joined</th><th /></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div className="row">
                      <Av initials={s.initials} size="sm" tone={s.tone} />
                      <div>
                        <Link className="lr-t" to={`/students/${s.id}`}>{s.name}</Link>
                        <div className="lr-s">{s.phone}</div>
                      </div>
                    </div>
                  </td>
                  <td className="small">{s.batch}</td>
                  <td className="num small">{s.roll}</td>
                  <td style={{ width: 130 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <Progress value={s.attendance} height={6} tone={s.attendance < 85 ? 'sand' : 'green'} />
                      <span className="num small">{s.attendance}%</span>
                    </div>
                  </td>
                  <td>{s.due > 0 ? <Badge tone="red">{s.due.toLocaleString()} due</Badge> : <Badge tone="green" dot>Paid</Badge>}</td>
                  <td className="small muted">{s.joined}</td>
                  <td className="t-right">
                    <div className="row" style={{ justifyContent: 'flex-end', gap: 2 }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setQuick(s)}>Quick view</button>
                      <Menu
                        label="Student actions"
                        items={[
                          { label: 'Full record', link: `/students/${s.id}` },
                          { label: 'Message guardian', icon: <IcSend size={14} /> },
                          { label: 'Edit details', icon: <IcEdit size={14} /> },
                          '-',
                          { label: 'Remove from batch', danger: true, icon: <IcTrash size={14} /> },
                        ]}
                        onPick={(l) => toast(l)}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span className="small muted">Showing {rows.length} students · 4 batches</span>
          <div className="flex-1" />
          <Link className="btn btn-ghost btn-sm" to="/enrollment">Go to enrollment <IcChevR size={13} /></Link>
        </div>
      </Card>

      {quick && (
        <div className="drawer-scrim" onClick={() => setQuick(null)}>
          <aside className="quick-panel" onClick={(e) => e.stopPropagation()}>
            <div className="row">
              <Av initials={quick.initials} size="lg" tone={quick.tone} />
              <div className="flex-1">
                <div className="qp-name">{quick.name}</div>
                <div className="qp-sub">{quick.batch} · Roll {quick.roll}</div>
              </div>
              <button className="icon-btn" aria-label="Close quick view" onClick={() => setQuick(null)}>✕</button>
            </div>
            <div className="row-wrap mt">
              <Badge tone="green" dot>{quick.attendance}% attendance</Badge>
              {quick.due > 0 ? <Badge tone="red">BDT {quick.due.toLocaleString()} due</Badge> : <Badge tone="green">Fee paid</Badge>}
              <Badge tone="neutral">{quick.joined}</Badge>
            </div>
            <div className="divider" />
            <div className="kv">
              <div><span>Guardian</span><b>{quick.guardian || 'Md. Abdul Karim'}</b></div>
              <div><span>Phone</span><b>{quick.phone}</b></div>
              <div><span>Last test</span><b>22 / 30</b></div>
              <div><span>Pre-absences</span><b>1 approved</b></div>
            </div>
            <div className="divider" />
            <div className="tiny-label">Recent activity</div>
            <div className="stack" style={{ marginTop: 8 }}>
              <div className="list-row" style={{ padding: '8px 0' }}><div className="flex-1"><div className="lr-t">Present · Sat 07 Dec</div><div className="lr-s">Physics Morning</div></div></div>
              <div className="list-row" style={{ padding: '8px 0' }}><div className="flex-1"><div className="lr-t">Fee received · BDT 2,400</div><div className="lr-s">bKash · 02 Dec</div></div></div>
              <div className="list-row" style={{ padding: '8px 0' }}><div className="flex-1"><div className="lr-t">Dynamics test · 22/30</div><div className="lr-s">01 Dec</div></div></div>
            </div>
            <div className="row mt">
              <button className="btn btn-outline flex-1" onClick={() => setQuick(null)}>Dismiss</button>
              <Link className="btn btn-primary flex-1" to={`/students/${quick.id}`}>Full record</Link>
            </div>
          </aside>
        </div>
      )}

      <Modal
        open={open}
        title="Enroll a student"
        sub="Adds the student to a batch and sends an invite to the student portal."
        onClose={() => setOpen(false)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <Link className="btn btn-primary" to="/enrollment" onClick={() => setOpen(false)}>Open full enrollment</Link>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Full name" required><input className="input" placeholder="Student name" /></Field>
          <Field label="Guardian phone" required><input className="input" placeholder="01XXXXXXXXX" /></Field>
          <Field label="Batch" required><select className="select">{BATCHES.map((b) => <option key={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Monthly fee (BDT)"><input className="input" defaultValue="2400" /></Field>
        </div>
        <p className="small muted mt-s">Enrollment needs 3 steps: student details, batch and fee plan, then invite. The full flow is on the Enrollment page.</p>
      </Modal>
    </>
  )
}
