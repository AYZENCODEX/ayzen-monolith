import React, { useState } from 'react'
import { PageHead, Card, Badge, useToast, Field, Notice, Progress, Av } from '../ui.jsx'
import { IcCheck, IcArrowR, IcArrowL, IcUsers, IcCash, IcSend, IcPlus } from '../icons.jsx'
import { BATCHES } from '../data.js'

const STEPS = ['Student details', 'Batch & fee plan', 'Guardian & invite']

export default function Enrollment() {
  const [step, setStep] = useState(0)
  const [done, setDone] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', school: '', batch: BATCHES[0].name, fee: '2400', discount: 'None', guardian: '', gphone: '', email: '' })
  const toast = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const valid = step === 0 ? form.name.trim().length > 2 && form.phone.trim().length >= 11 : step === 1 ? !!form.batch : true

  if (done) {
    return (
      <>
        <PageHead eyebrow="People" title="Enrollment complete" sub="The student is in the batch and the portal invite is on its way." />
        <Card title="Ayesha-style success screen" sub="What the office sees after enrolling">
          <div className="success-block">
            <div className="success-ico"><IcCheck size={22} /></div>
            <h2 className="success-t">{form.name || 'New student'} enrolled</h2>
            <p className="success-s">{form.batch} · BDT {Number(form.fee).toLocaleString()} monthly · invite sent to {form.gphone || 'guardian phone'}</p>
            <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 14 }}>
              <Badge tone="green" dot>Seat 33 / 50</Badge>
              <Badge tone="neutral">SMS + portal invite</Badge>
              <Badge tone="neutral">First invoice 01 Jan</Badge>
            </div>
            <div className="row" style={{ justifyContent: 'center', marginTop: 18 }}>
              <button className="btn btn-outline" onClick={() => { setDone(false); setStep(0); setForm({ ...form, name: '', phone: '' }) }}>Enroll another</button>
              <button className="btn btn-primary" onClick={() => toast('Opening student record')}>Open student record <IcArrowR size={14} /></button>
            </div>
          </div>
        </Card>
        <Card className="mt" title="What happened" sub="Behind the success screen">
          <div className="perm-grid">
            <div className="role-row"><div className="role-t">Seat reserved</div><div className="role-p">Batch count moved 32 → 33. Plan Lite allows 50.</div></div>
            <div className="role-row"><div className="role-t">Invite link generated</div><div className="role-p">Single-use, valid 7 days, batch locked once accepted.</div></div>
            <div className="role-row"><div className="role-t">Fee schedule created</div><div className="role-p">First invoice drafts on the 1st, discount applied if set.</div></div>
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHead
        eyebrow="People"
        title="Enrollment"
        sub="Three steps, nothing optional hidden behind an advanced menu. Fees and invites are set here, not later."
      />

      <div className="steps-bar">
        {STEPS.map((s, i) => (
          <div className="step" key={s} data-state={i < step ? 'done' : i === step ? 'on' : 'todo'}>
            <span className="step-n">{i < step ? <IcCheck size={12} /> : i + 1}</span>
            <span className="step-t">{s}</span>
            {i < STEPS.length - 1 && <span className="step-line" />}
          </div>
        ))}
      </div>

      <div className="grid split-2" style={{ marginTop: 16 }}>
        <Card
          title={STEPS[step]}
          sub={`Step ${step + 1} of 3`}
          actions={<Badge tone="neutral">Draft saved</Badge>}
        >
          {step === 0 && (
            <div className="form-grid">
              <Field label="Full name" required><input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Tanvir Ahmed" /></Field>
              <Field label="Student phone" required hint="Used for the portal invite"><input className="input" value={form.phone} onChange={set('phone')} placeholder="01XXXXXXXXX" /></Field>
              <Field label="School or college"><input className="input" value={form.school} onChange={set('school')} placeholder="e.g. Notre Dame College" /></Field>
              <Field label="Date of birth"><input className="input" type="date" /></Field>
              <Field label="Photo" hint="Optional, used on the student ID"><input className="input" type="file" /></Field>
            </div>
          )}
          {step === 1 && (
            <div className="form-grid">
              <Field label="Batch" required hint="Only batches with free seats are listed">
                <select className="select" value={form.batch} onChange={set('batch')}>
                  {BATCHES.map((b) => <option key={b.id}>{b.name} · {b.students}/50</option>)}
                </select>
              </Field>
              <Field label="Monthly fee (BDT)" required><input className="input" value={form.fee} onChange={set('fee')} /></Field>
              <Field label="Discount"><select className="select" value={form.discount} onChange={set('discount')}><option>None</option><option>Sibling 10%</option><option>Merit 25%</option><option>Full waiver</option></select></Field>
              <Field label="Billing day"><select className="select"><option>1st of month</option><option>5th of month</option><option>10th of month</option></select></Field>
              <Field label="First invoice" hint="Fee is charged from this month"><input className="input" type="date" defaultValue="2027-01-01" /></Field>
            </div>
          )}
          {step === 2 && (
            <div className="form-grid">
              <Field label="Guardian name" required><input className="input" value={form.guardian} onChange={set('guardian')} placeholder="e.g. Md. Abdul Karim" /></Field>
              <Field label="Guardian phone" required hint="Receives fee and absence SMS"><input className="input" value={form.gphone} onChange={set('gphone')} placeholder="01XXXXXXXXX" /></Field>
              <Field label="Guardian email" hint="Optional"><input className="input" value={form.email} onChange={set('email')} placeholder="name@email.com" /></Field>
              <Field label="Relation"><select className="select"><option>Father</option><option>Mother</option><option>Uncle</option><option>Self</option></select></Field>
            </div>
          )}

          <div className="row mt" style={{ marginTop: 18 }}>
            {step > 0 && <button className="btn btn-ghost" onClick={() => setStep(step - 1)}><IcArrowL size={14} /> Back</button>}
            <div className="flex-1" />
            {step < 2 ? (
              <button className="btn btn-primary" disabled={!valid} onClick={() => setStep(step + 1)}>Continue <IcArrowR size={14} /></button>
            ) : (
              <button className="btn btn-primary" onClick={() => { setDone(true); toast('Student enrolled') }}><IcCheck size={14} /> Enroll student</button>
            )}
          </div>
        </Card>

        <div className="stack">
          <Card title="Summary" sub="Checks as you type">
            <div className="kv">
              <div><span>Student</span><b>{form.name || '—'}</b></div>
              <div><span>Phone</span><b>{form.phone || '—'}</b></div>
              <div><span>Batch</span><b>{form.batch}</b></div>
              <div><span>Monthly fee</span><b>BDT {Number(form.fee || 0).toLocaleString()}</b></div>
              <div><span>Discount</span><b>{form.discount}</b></div>
              <div><span>Guardian</span><b>{form.guardian || '—'}</b></div>
            </div>
            <div className="divider" />
            <div className="spread"><span className="small muted">Batch seats used</span><b className="num small">32 / 50</b></div>
            <Progress value={64} height={7} tone="sand" />
            <p className="small muted mt-s">Lite plan: 18 seats left. Enrollment pauses at 50 until you upgrade.</p>
          </Card>
          <Card title="Invite preview" sub="What the guardian receives">
            <div className="invite-preview">
              <div className="ip-head">Okass · Coaching Workspace</div>
              <p className="ip-body">Assalamu alaikum. {form.name || 'Your child'} has been enrolled in <b>{form.batch}</b>. Open the student portal to see the timetable, syllabus and fee receipts.</p>
              <div className="ip-link">okass.app/join/hsc-phy-26</div>
            </div>
            <button className="btn btn-soft btn-block mt" onClick={() => toast('Invite style saved')}><IcSend size={14} /> Save invite template</button>
          </Card>
          <Notice tone="neutral" title="Seat rules">
            Enrollment is blocked once a batch hits the plan cap. Nothing is silently overbooked.
          </Notice>
        </div>
      </div>
    </>
  )
}
