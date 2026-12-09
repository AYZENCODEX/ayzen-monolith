import React, { useState } from 'react'
import { PageHead, Card, Badge, StatusPill, Av, useToast, Tabs, Modal, Field, Notice } from '../ui.jsx'
import { IcPlus, IcCalendar, IcSwap, IcCheck, IcX, IcSend } from '../icons.jsx'

const REQUESTS = [
  { id: 'RQ-1041', type: 'Pre-absence', student: 'Ayesha Rahman', initials: 'AR', tone: 'mint', batch: 'HSC 2026 Physics', from: '11 Dec', to: '12 Dec', reason: 'Family trip to Sylhet', status: 'Pending', backup: 'Yes' },
  { id: 'RQ-1040', type: 'Backup class', student: 'Tanvir Ahmed', initials: 'TA', tone: 'sand', batch: 'SSC 2027 Higher Math', from: '10 Dec', to: '10 Dec', reason: 'Missed class 03 Dec', status: 'Approved', backup: 'Scheduled' },
  { id: 'RQ-1039', type: 'Batch change', student: 'Nusrat Jahan', initials: 'NJ', tone: 'forest', batch: 'Admission Chemistry', from: '13 Dec', to: '-', reason: 'Moving to evening batch', status: 'Pending', backup: '-' },
  { id: 'RQ-1038', type: 'Pre-absence', student: 'Rakib Hasan', initials: 'RH', tone: 'cream', batch: 'HSC 2026 English', from: '08 Dec', to: '09 Dec', reason: 'Fever, doctor advised rest', status: 'Approved', backup: 'Offered' },
  { id: 'RQ-1037', type: 'Fee waiver', student: 'Sadia Islam', initials: 'SI', tone: 'mint', batch: 'HSC 2026 Physics', from: '-', to: '-', reason: 'Requesting 20% sibling discount', status: 'Rejected', backup: '-' },
]

export default function Requests() {
  const [tab, setTab] = useState('Pending')
  const [open, setOpen] = useState(null)
  const toast = useToast()
  const rows = tab === 'All' ? REQUESTS : REQUESTS.filter((r) => r.status === tab)

  return (
    <>
      <PageHead
        eyebrow="Finance · Academics"
        title="Requests"
        sub="Pre-absences, backup classes, batch changes and fee waivers. Approving a pre-absence reserves the seat and offers a backup slot."
      >
        <Tabs items={['Pending', 'Approved', 'Rejected', 'All']} value={tab} onChange={setTab} />
        <button className="btn btn-primary btn-sm" onClick={() => toast('New request form opened')}><IcPlus size={14} /> New request</button>
      </PageHead>

      <Notice tone="sand" title="2 requests waiting on you">
        A pre-absence from 11 Dec is still unapproved and the backup slot closes 24 hours before class.
      </Notice>

      <div className="grid g4 mt">
        <div className="stat"><div className="st-label"><span>Pending</span></div><div className="st-val num">{REQUESTS.filter((r) => r.status === 'Pending').length}</div><div className="st-foot"><span>Needs a decision</span></div></div>
        <div className="stat"><div className="st-label"><span>Approved this week</span></div><div className="st-val num">9</div><div className="st-foot"><span>6 backups scheduled</span></div></div>
        <div className="stat"><div className="st-label"><span>Avg. decision time</span></div><div className="st-val num">4<small>h</small></div><div className="st-foot"><span className="trend" data-up="true">▲ faster</span><span>vs Nov</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Seats held</span></div><div className="st-val num">3</div><div className="st-foot"><span>Pre-absence holds</span></div></div>
      </div>

      <Card className="mt" title={`${tab} requests`} sub="Oldest first · SLA 24 hours" bodyPad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Request</th><th>Student</th><th>Dates</th><th>Reason</th><th>Backup</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="lr-t">{r.type}</div>
                    <div className="lr-s">{r.id}</div>
                  </td>
                  <td>
                    <div className="row">
                      <Av initials={r.initials} size="sm" tone={r.tone} />
                      <div><div className="lr-t">{r.student}</div><div className="lr-s">{r.batch}</div></div>
                    </div>
                  </td>
                  <td className="small">{r.from}{r.to !== '-' ? ` → ${r.to}` : ''}</td>
                  <td className="small muted" style={{ maxWidth: 220 }}>{r.reason}</td>
                  <td><Badge tone={r.backup === 'Offered' || r.backup === 'Scheduled' ? 'green' : 'neutral'}>{r.backup}</Badge></td>
                  <td><StatusPill status={r.status} /></td>
                  <td className="t-right">
                    {r.status === 'Pending' ? (
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 4 }}>
                        <button className="btn btn-soft btn-sm" onClick={() => { setOpen(r); }}>Review</button>
                      </div>
                    ) : (
                      <button className="btn btn-ghost btn-sm" onClick={() => toast('Request reopened')}>Reopen</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={!!open}
        title={open ? `${open.type} · ${open.student}` : ''}
        sub={open ? `${open.batch} · ${open.from}${open.to !== '-' ? ` to ${open.to}` : ''}` : ''}
        onClose={() => setOpen(null)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(null)}>
              <IcX size={14} /> Reject
            </button>
            <button className="btn btn-outline" onClick={() => { setOpen(null); toast('Backup class offered') }}>
              <IcSwap size={14} /> Approve + backup
            </button>
            <button className="btn btn-primary" onClick={() => { setOpen(null); toast('Request approved · seat held') }}>
              <IcCheck size={14} /> Approve
            </button>
          </>
        }
      >
        {open && (
          <>
            <div className="kv">
              <div><span>Reason given</span><b>{open.reason}</b></div>
              <div><span>Attendance</span><b>94% overall</b></div>
              <div><span>Fee status</span><b>Paid up to December</b></div>
              <div><span>Guardian</span><b>+880 17xx-xxxxxx</b></div>
            </div>
            <div className="divider" />
            <div className="row-wrap">
              <Badge tone="green" dot>Seat will be held</Badge>
              <Badge tone="neutral">SMS to guardian on approval</Badge>
              <Badge tone="neutral">Backup within 7 days</Badge>
            </div>
            <p className="small muted mt-s">Approving keeps the seat, marks the days as excused rather than absent, and offers the first available backup class.</p>
          </>
        )}
      </Modal>
    </>
  )
}
