import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHead, Card, Badge, Av, Progress, Tabs, StatusPill, useToast, Menu, Notice } from '../ui.jsx'
import { Heatmap, TrackList } from '../charts.jsx'
import { IcArrowL, IcSend, IcEdit, IcCash, IcCheck, IcDownload } from '../icons.jsx'
import { STUDENTS, HEAT_DATA, ATTENDANCE_DAYS } from '../data.js'

export default function StudentDetail() {
  const { id } = useParams()
  const [tab, setTab] = useState('Overview')
  const toast = useToast()
  const s = STUDENTS.find((x) => x.id === id) || STUDENTS[0]

  return (
    <>
      <div className="crumbs">
        <Link to="/students" className="crumb-link"><IcArrowL size={13} /> Students</Link>
        <span className="crumb-sep">/</span>
        <span className="crumb-now">{s.name}</span>
      </div>

      <div className="profile-head">
        <Av initials={s.initials} size="xl" tone={s.tone} />
        <div className="flex-1">
          <div className="row" style={{ gap: 10 }}>
            <h1 className="ph-name">{s.name}</h1>
            <Badge tone="green" dot>Active</Badge>
          </div>
          <div className="ph-sub">{s.batch} · Roll {s.roll} · Joined {s.joined}</div>
          <div className="row-wrap" style={{ marginTop: 10 }}>
            <span className="chip">{s.phone}</span>
            <span className="chip">Guardian · {s.guardian || 'Md. Abdul Karim'}</span>
            <span className="chip on">{s.attendance}% attendance</span>
          </div>
        </div>
        <div className="row">
          <button className="btn btn-outline btn-sm" onClick={() => toast('Message sent to guardian')}><IcSend size={14} /> Message</button>
          <button className="btn btn-primary btn-sm" onClick={() => toast('Editing student record')}><IcEdit size={14} /> Edit</button>
          <Menu label="More actions" items={[{ label: 'Download record', icon: <IcDownload size={14} /> }, { label: 'Move to another batch' }, '-', { label: 'Deactivate student', danger: true }]} onPick={(l) => toast(l)} />
        </div>
      </div>

      <div className="grid g4">
        <div className="stat" data-accent="true"><div className="st-label"><span>Attendance</span></div><div className="st-val num">{s.attendance}<small>%</small></div><div className="st-foot"><span className="trend" data-up={s.attendance > 85 ? 'true' : 'false'}>{s.attendance > 85 ? '▲' : '▼'} 2.4%</span><span>this term</span></div></div>
        <div className="stat"><div className="st-label"><span>Fee status</span></div><div className="st-val" style={{ fontSize: 20 }}>{s.due > 0 ? 'BDT ' + s.due.toLocaleString() : 'Paid'}</div><div className="st-foot"><span>{s.due > 0 ? 'Overdue 6 days' : 'Up to December'}</span></div></div>
        <div className="stat"><div className="st-label"><span>Average marks</span></div><div className="st-val num">73<small>%</small></div><div className="st-foot"><span>Across 4 tests</span></div></div>
        <div className="stat"><div className="st-label"><span>Classes missed</span></div><div className="st-val num">4</div><div className="st-foot"><span>2 excused</span></div></div>
      </div>

      <Tabs items={['Overview', 'Attendance', 'Fees', 'Tests', 'Documents']} value={tab} onChange={setTab} />

      {tab === 'Overview' && (
        <div className="grid split-2 mt">
          <div className="stack">
            <Card title="Attendance pattern" sub="Last 11 weeks">
              <Heatmap data={HEAT_DATA} days={ATTENDANCE_DAYS.slice(0, 4)} />
            </Card>
            <Card title="Test performance" sub="Normalised to 100%">
              <TrackList
                rows={[
                  { label: 'Weekly Test 03 · Dynamics', value: 73, display: '22/30', tone: 'green' },
                  { label: 'Weekly Test 02 · Motion', value: 67, display: '20/30', tone: 'sand' },
                  { label: 'Monthly Test · Term 2', value: 81, display: '49/60', tone: 'green' },
                  { label: 'Class Test · Vectors', value: 58, display: '11/20', tone: 'red' },
                ]}
              />
            </Card>
          </div>
          <div className="stack">
            <Card title="Profile" sub="Contact and guardian details">
              <div className="kv">
                <div><span>Student phone</span><b>{s.phone}</b></div>
                <div><span>Guardian</span><b>{s.guardian || 'Md. Abdul Karim'}</b></div>
                <div><span>Guardian phone</span><b>+880 17xx-448210</b></div>
                <div><span>Address</span><b>Mirpur 10, Dhaka</b></div>
                <div><span>School</span><b>Notre Dame College</b></div>
                <div><span>Portal</span><b>Invite accepted 14 Sep</b></div>
              </div>
            </Card>
            <Card title="Recent activity" sub="Last 7 days">
              {[
                ['Present · Physics Morning', 'Sat 07 Dec'],
                ['Fee received · BDT 2,400', '02 Dec'],
                ['Dynamics test · 22/30', '01 Dec'],
                ['Pre-absence requested · 11 Dec', '30 Nov'],
              ].map(([t, d]) => (
                <div className="list-row" key={t}>
                  <span className="dot" data-tone="green" />
                  <div className="flex-1"><div className="lr-t">{t}</div><div className="lr-s">{d}</div></div>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}

      {tab === 'Attendance' && (
        <Card className="mt" title="Attendance register" sub="Every class since enrollment" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Class</th><th>Status</th><th>Marked by</th><th>Note</th></tr></thead>
              <tbody>
                {[['07 Dec', 'Physics · Dynamics', 'Present', 'Mahmuda Khatun', '-'],
                  ['05 Dec', 'Physics · Energy', 'Present', 'Mahmuda Khatun', '-'],
                  ['03 Dec', 'Physics · Work', 'Absent', 'Mahmuda Khatun', 'No pre-absence filed'],
                  ['30 Nov', 'Physics · Motion', 'Excused', 'Rafiul Hasan', 'Medical note'],
                  ['28 Nov', 'Physics · Vectors', 'Late', 'Mahmuda Khatun', 'Arrived 12 min late']].map((r) => (
                  <tr key={r[0]}>
                    <td className="num small">{r[0]}</td>
                    <td className="small">{r[1]}</td>
                    <td><StatusPill status={r[2] === 'Excused' ? 'Approved' : r[2]} /></td>
                    <td className="small">{r[3]}</td>
                    <td className="small muted">{r[4]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'Fees' && (
        <div className="grid split-2 mt">
          <Card title="Payment history" sub="All receipts on this record" bodyPad={false}>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Date</th><th>Method</th><th>TrxID</th><th className="t-right">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {[['02 Dec', 'bKash', 'BK8827411', 2400, 'Paid'], ['02 Nov', 'bKash', 'BK8712004', 2400, 'Paid'], ['03 Oct', 'Cash', '—', 2400, 'Paid'], ['01 Sep', 'bKash', 'BK8441020', 2400, 'Paid']].map((r) => (
                    <tr key={r[2]}>
                      <td className="small">{r[0]}</td>
                      <td><Badge tone={r[1] === 'bKash' ? 'sand' : 'neutral'}>{r[1]}</Badge></td>
                      <td className="num small">{r[2]}</td>
                      <td className="t-right num"><b>{r[3].toLocaleString()}</b></td>
                      <td><StatusPill status={r[4]} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card-foot"><span className="small muted">Total paid this term · BDT 9,600</span><div className="flex-1" /><Badge tone="green" dot>No dues</Badge></div>
          </Card>
          <Card title="Fee plan" sub="What this student is billed">
            <div className="kv">
              <div><span>Monthly fee</span><b>BDT 2,400</b></div>
              <div><span>Billing day</span><b>1st of month</b></div>
              <div><span>Discount</span><b>Sibling · 10%</b></div>
              <div><span>Next invoice</span><b>01 Jan 2027</b></div>
            </div>
            <button className="btn btn-soft btn-block mt" onClick={() => toast('Invoice generated and sent')}><IcCash size={14} /> Generate next invoice</button>
          </Card>
        </div>
      )}

      {tab === 'Tests' && (
        <Card className="mt" title="All tests" sub="Marks, grade and rank in batch" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Test</th><th>Date</th><th>Marks</th><th>Grade</th><th>Batch rank</th><th>Remark</th></tr></thead>
              <tbody>
                {[['Dynamics · Weekly 03', '01 Dec', '22/30', 'B', '7 / 24', 'Improving on power theorem'],
                  ['Motion · Weekly 02', '17 Nov', '20/30', 'B', '9 / 24', 'Sign errors in vectors'],
                  ['Term 2 Monthly', '02 Nov', '49/60', 'A', '6 / 24', 'Strongest paper so far'],
                  ['Vectors · Class test', '21 Oct', '11/20', 'C', '14 / 24', 'Book support class']].map((r) => (
                  <tr key={r[0]}>
                    <td><b>{r[0]}</b></td>
                    <td className="small">{r[1]}</td>
                    <td className="num">{r[2]}</td>
                    <td><Badge tone={r[3] === 'A' ? 'green' : r[3] === 'B' ? 'sand' : 'red'}>{r[3]}</Badge></td>
                    <td className="num small">{r[4]}</td>
                    <td className="small muted">{r[5]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'Documents' && (
        <Card className="mt" title="Documents" sub="Uploaded by office or guardian">
          <Notice tone="neutral" title="2 files on record">
            Documents are visible to administrators and the guardian only, never to other students.
          </Notice>
          {[['Birth certificate.pdf', '240 KB · uploaded 14 Sep'], ['Guardian NID.jpg', '1.2 MB · uploaded 14 Sep']].map(([n, m]) => (
            <div className="list-row" key={n}>
              <div className="flex-1"><div className="lr-t">{n}</div><div className="lr-s">{m}</div></div>
              <button className="btn btn-ghost btn-sm" onClick={() => toast('Download started')}><IcDownload size={13} /> Download</button>
            </div>
          ))}
          <button className="btn btn-soft btn-block mt" onClick={() => toast('Upload dialog opened')}>Upload document</button>
        </Card>
      )}
    </>
  )
}
