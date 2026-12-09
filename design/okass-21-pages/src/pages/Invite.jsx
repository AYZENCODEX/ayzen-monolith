import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast, Badge, Field, Progress } from '../ui.jsx'
import { IcCheck, IcArrowR, IcUsers, IcCopy, IcShield, IcLink } from '../icons.jsx'

export default function Invite() {
  const [step, setStep] = useState(0)
  const [code] = useState('hsc-phy-26')
  const [form, setForm] = useState({ name: '', phone: '', otp: '' })
  const [verified, setVerified] = useState(false)
  const toast = useToast()
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <div className="portal invite-wrap">
      <div className="invite-split">
        <aside className="invite-side">
          <div className="portal-brand">
            <span className="brand-mark">O</span>
            <div>
              <div className="pb-name">Okass</div>
              <div className="pb-sub">Student portal</div>
            </div>
          </div>
          <h1 className="invite-h">Join your batch in one link</h1>
          <p className="invite-p">Your coaching sent you this invite. Verify your phone number and the timetable, syllabus and fee receipts are yours.</p>
          <div className="invite-facts">
            <div className="if-row"><IcUsers size={15} /><div><b>HSC 2026 Physics — Morning</b><span>24 students · Mahmuda Khatun</span></div></div>
            <div className="if-row"><IcShield size={15} /><div><b>Invite is batch locked</b><span>One use, expires in 7 days</span></div></div>
            <div className="if-row"><IcCopy size={15} /><div><b>No app to install</b><span>Works in any browser</span></div></div>
          </div>
          <div className="invite-code">
            <span className="tiny-label">Invite code</span>
            <div className="row" style={{ gap: 8 }}>
              <span className="code-chip">okass.app/join/{code}</span>
              <button className="icon-btn" aria-label="Copy invite link" onClick={() => toast('Invite link copied')}><IcCopy size={14} /></button>
            </div>
          </div>
        </aside>

        <main className="invite-main">
          {step === 0 && (
            <>
              <div className="tiny-label">Step 1 of 2</div>
              <h2 className="invite-step-t">Confirm your details</h2>
              <p className="small muted">Use the number your coaching has on file. It is how they match you to the batch.</p>
              <div className="stack" style={{ marginTop: 18 }}>
                <Field label="Full name" required><input className="input" value={form.name} onChange={set('name')} placeholder="As on your admit card" /></Field>
                <Field label="Phone number" required hint="The one registered with the coaching"><input className="input" value={form.phone} onChange={set('phone')} placeholder="01XXXXXXXXX" /></Field>
              </div>
              <button
                className="btn btn-primary btn-block mt"
                disabled={form.phone.length < 11 || form.name.length < 3}
                onClick={() => { setStep(1); toast('OTP sent by SMS') }}
              >
                Send OTP <IcArrowR size={14} />
              </button>
              <p className="small muted mt-s">Trouble joining? Ask your coaching to re-send the invite.</p>
            </>
          )}

          {step === 1 && (
            <>
              <div className="tiny-label">Step 2 of 2</div>
              <h2 className="invite-step-t">Enter the 6-digit code</h2>
              <p className="small muted">Sent to {form.phone}. The code expires in 5 minutes.</p>
              <div className="otp-row">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <input key={i} className="otp-box" maxLength={1} value={form.otp[i] || ''} onChange={(e) => {
                    const v = (form.otp + '').split('')
                    v[i] = e.target.value.replace(/\D/, '')
                    setForm((f) => ({ ...f, otp: v.join('').slice(0, 6) }))
                  }} />
                ))}
              </div>
              <Progress value={(form.otp.length / 6) * 100} height={5} />
              <button className="btn btn-primary btn-block mt" disabled={form.otp.length < 6} onClick={() => { setVerified(true); toast('Number verified') }}>
                <IcCheck size={14} /> Verify and join
              </button>
              <button className="btn btn-ghost btn-block mt-s" onClick={() => toast('New code sent')}>Resend code</button>

              {verified && (
                <div className="otp-ok">
                  <IcCheck size={14} /> Verified. Your portal opens in a second.
                </div>
              )}
            </>
          )}

          <div className="invite-foot">
            <span className="small muted">Already joined?</span>
            <Link className="btn btn-ghost btn-sm" to="/portal">Open student portal <IcArrowR size={13} /></Link>
          </div>
        </main>
      </div>
    </div>
  )
}
