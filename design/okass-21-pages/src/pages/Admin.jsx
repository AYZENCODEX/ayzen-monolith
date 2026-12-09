import React, { useState } from 'react'
import { PageHead, Card, Badge, Av, StatusPill, useToast, Tabs, Modal, Field, Switch } from '../ui.jsx'
import { IcPlus, IcUsers, IcShield, IcSearch, IcEdit, IcTrash, IcSend } from '../icons.jsx'

const TEAM = [
  { id: 'u1', name: 'Rafiul Hasan', initials: 'RH', role: 'Administrator', email: 'rafiul@okass.app', batch: 'All batches', last: 'Active now', status: 'Active' },
  { id: 'u2', name: 'Mahmuda Khatun', initials: 'MK', role: 'Tutor', email: 'mahmuda@okass.app', batch: 'HSC Physics', last: '12 min ago', status: 'Active' },
  { id: 'u3', name: 'Shafiq Alam', initials: 'SA', role: 'Tutor', email: 'shafiq@okass.app', batch: 'Higher Math', last: '2 hours ago', status: 'Active' },
  { id: 'u4', name: 'Rehana Parvin', initials: 'RP', role: 'Office staff', email: 'office@okass.app', batch: 'Front desk', last: 'Yesterday', status: 'Active' },
  { id: 'u5', name: 'Imran Chowdhury', initials: 'IC', role: 'Tutor', email: 'imran@okass.app', batch: 'Chemistry', last: '6 days ago', status: 'Invited' },
]

const PERMS = [
  ['Console', 'View', 'View', 'View', 'View'],
  ['Batches', 'Full', 'Own only', 'Own only', 'View'],
  ['Attendance', 'Full', 'Own only', 'Own only', 'None'],
  ['Payments', 'Full', 'View', 'None', 'Record cash'],
  ['Requests', 'Approve', 'Raise', 'Raise', 'Raise'],
  ['Settings', 'Full', 'None', 'None', 'None'],
]

export default function Admin() {
  const [tab, setTab] = useState('Team')
  const [open, setOpen] = useState(false)
  const [scope, setScope] = useState(true)
  const toast = useToast()

  return (
    <>
      <PageHead
        eyebrow="Workspace"
        title="Admin portal"
        sub="Who can open what. Tutors see their own batches, office staff see cash and requests, and only administrators touch settings."
      >
        <Tabs items={['Team', 'Permissions', 'Activity']} value={tab} onChange={setTab} />
        <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><IcPlus size={14} /> Invite member</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat"><div className="st-label"><IcUsers size={14} /><span>Team members</span></div><div className="st-val num">{TEAM.length}</div><div className="st-foot"><span>1 invite pending</span></div></div>
        <div className="stat"><div className="st-label"><IcShield size={14} /><span>Administrators</span></div><div className="st-val num">1</div><div className="st-foot"><span>Sole owner account</span></div></div>
        <div className="stat"><div className="st-label"><span>Tutors</span></div><div className="st-val num">3</div><div className="st-foot"><span>2 active today</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Audit events</span></div><div className="st-val num">142</div><div className="st-foot"><span>Last 7 days</span></div></div>
      </div>

      {tab === 'Team' && (
        <Card className="mt" title="Team" sub="Batch scoping applies automatically to every role except administrator" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Member</th><th>Role</th><th>Scope</th><th>Last seen</th><th>Status</th><th /></tr></thead>
              <tbody>
                {TEAM.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div className="row">
                        <Av initials={m.initials} size="sm" tone={m.role === 'Administrator' ? 'forest' : 'mint'} />
                        <div><div className="lr-t">{m.name}</div><div className="lr-s">{m.email}</div></div>
                      </div>
                    </td>
                    <td><Badge tone={m.role === 'Administrator' ? 'green' : 'neutral'}>{m.role}</Badge></td>
                    <td className="small">{m.batch}</td>
                    <td className="small muted">{m.last}</td>
                    <td><StatusPill status={m.status === 'Active' ? 'Active' : 'Pending'} /></td>
                    <td className="t-right">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 2 }}>
                        <button className="icon-btn" aria-label="Edit member" onClick={() => setOpen(true)}><IcEdit size={14} /></button>
                        <button className="icon-btn" aria-label="Remove member" onClick={() => toast(m.name + ' removed from workspace')}><IcTrash size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="small muted">Tutors can be assigned to more than one batch without changing their plan.</span>
            <div className="flex-1" />
            <button className="btn btn-soft btn-sm" onClick={() => toast('Invite link copied')}>Copy team invite</button>
          </div>
        </Card>
      )}

      {tab === 'Permissions' && (
        <Card className="mt" title="Role permissions" sub="Applies to every member with that role" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Area</th><th>Administrator</th><th>Tutor</th><th>Assistant tutor</th><th>Office staff</th></tr></thead>
              <tbody>
                {PERMS.map((r) => (
                  <tr key={r[0]}>
                    <td><b>{r[0]}</b></td>
                    {r.slice(1).map((c, i) => (
                      <td key={i}>
                        <span className="perm-cell" data-full={c === 'Full' || c === 'Approve'} data-none={c === 'None'}>{c}</span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="small muted">Own only = limited to batches the member is assigned to.</span>
            <div className="flex-1" />
            <button className="btn btn-outline btn-sm" onClick={() => toast('Permission matrix saved')}>Save changes</button>
          </div>
        </Card>
      )}

      {tab === 'Activity' && (
        <div className="grid split-2 mt">
          <Card title="Recent activity" sub="Last 24 hours">
            {[
              ['Mahmuda Khatun', 'Marked attendance for HSC Physics', '08:12', 'green'],
              ['Rehana Parvin', 'Recorded cash payment · BDT 2,400', '09:40', 'sand'],
              ['Rafiul Hasan', 'Approved pre-absence · RQ-1040', '10:05', 'green'],
              ['Shafiq Alam', 'Published Dynamics test marks', '11:22', 'neutral'],
              ['Rafiul Hasan', 'Used a developer key to read /students', '13:07', 'sand'],
            ].map(([who, what, when, tone]) => (
              <div className="list-row" key={what}>
                <span className="dot" data-tone={tone} />
                <div className="flex-1"><div className="lr-t">{what}</div><div className="lr-s">{who}</div></div>
                <span className="small muted num">{when}</span>
              </div>
            ))}
          </Card>
          <Card title="Security signals" sub="Auto-monitored">
            <div className="row-wrap">
              <Badge tone="green" dot>No failed logins</Badge>
              <Badge tone="neutral">1 new device</Badge>
              <Badge tone="green" dot>2FA on owner</Badge>
            </div>
            <p className="small muted mt-s">A new device signed in from Dhaka at 06:41. If that was not your team, revoke the session in Security.</p>
            <button className="btn btn-outline btn-block mt" onClick={() => toast('Security settings opened')}>Open security</button>
          </Card>
        </div>
      )}

      <Modal
        open={open}
        title="Invite a team member"
        sub="They receive an email link and join with the role you pick."
        onClose={() => setOpen(false)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => { setOpen(false); toast('Invite sent') }}><IcSend size={14} /> Send invite</button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Full name" required><input className="input" placeholder="e.g. Mahmuda Khatun" /></Field>
          <Field label="Email" required><input className="input" placeholder="name@okass.app" /></Field>
          <Field label="Role" required><select className="select"><option>Tutor</option><option>Assistant tutor</option><option>Office staff</option><option>Administrator</option></select></Field>
          <Field label="Batch scope" hint="Tutors only see assigned batches"><select className="select"><option>All batches</option><option>HSC 2026 Physics</option><option>SSC 2027 Higher Math</option></select></Field>
        </div>
        <div className="divider" />
        <Switch checked={scope} onChange={setScope} label="Send them the batch syllabus on join" />
      </Modal>
    </>
  )
}
