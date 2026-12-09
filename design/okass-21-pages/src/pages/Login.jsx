import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useToast, Badge, Field, Switch } from '../ui.jsx'
import { IcShield, IcCheck, IcArrowR, IcKey, IcUsers, IcCash, IcCalendar } from '../icons.jsx'

export default function Login() {
  const [email, setEmail] = useState('rafiul@okass.app')
  const [pwd, setPwd] = useState('')
  const [remember, setRemember] = useState(true)
  const nav = useNavigate()
  const toast = useToast()

  const submit = (e) => {
    e.preventDefault()
    toast('Signing in…')
    setTimeout(() => nav('/'), 400)
  }

  return (
    <div className="login-wrap">
      <aside className="login-side">
        <div className="portal-brand">
          <span className="brand-mark">O</span>
          <div>
            <div className="pb-name">Okass</div>
            <div className="pb-sub">Coaching workspace</div>
          </div>
        </div>
        <h1 className="login-h">Everything the coaching runs on, in one place.</h1>
        <p className="login-p">Attendance, batches, fees and the student portal. Built for coachings in Bangladesh, priced flat in BDT.</p>
        <div className="login-facts">
          <div className="lf"><IcUsers size={15} /><div><b>Batches that explain themselves</b><span>Cards, quick view, one-tap enroll.</span></div></div>
          <div className="lf"><IcCash size={15} /><div><b>bKash and Nagad reconciled</b><span>TrxID matching, receipts by SMS.</span></div></div>
          <div className="lf"><IcCalendar size={15} /><div><b>Attendance in 10 seconds</b><span>All present by default, tap the absences.</span></div></div>
        </div>
        <div className="login-quote">
          “We stopped maintaining a paper register in September. The fee follow-up alone paid for the plan.”
          <span className="small muted">— Coaching owner, Mirpur</span>
        </div>
      </aside>

      <main className="login-main">
        <div className="login-card">
          <div className="row" style={{ gap: 8 }}>
            <span className="tiny-label">Sign in</span>
            <Badge tone="green" dot>Workspace live</Badge>
          </div>
          <h2 className="login-t">Welcome back</h2>
          <p className="small muted">Use your administrator account for this workspace.</p>

          <form onSubmit={submit} className="stack" style={{ marginTop: 18 }}>
            <Field label="Work email" required><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} type="email" /></Field>
            <Field label="Password" required><input className="input" value={pwd} onChange={(e) => setPwd(e.target.value)} type="password" placeholder="••••••••••••" /></Field>
            <div className="spread">
              <Switch checked={remember} onChange={setRemember} label="Keep me signed in" />
              <button type="button" className="link-btn" onClick={() => toast('Reset link sent')}>Forgot password?</button>
            </div>
            <button className="btn btn-primary btn-block" type="submit">
              Sign in <IcArrowR size={14} />
            </button>
          </form>

          <div className="login-or"><span>or</span></div>

          <button className="btn btn-outline btn-block" onClick={() => toast('Passkey prompt sent to your iPhone')}>
            <IcKey size={14} /> Use passkey
          </button>
          <button className="btn btn-ghost btn-block mt-s" onClick={() => toast('Sign-in code sent by SMS')}>
            <IcShield size={14} /> Email me a sign-in code
          </button>

          <div className="login-foot">
            <span className="small muted">Student or guardian?</span>
            <Link className="btn btn-ghost btn-sm" to="/invite">Open student portal <IcArrowR size={13} /></Link>
          </div>
        </div>
        <div className="login-trust">
          <span><IcCheck size={12} /> 2FA required</span>
          <span><IcCheck size={12} /> Data stored in Dhaka</span>
          <span><IcCheck size={12} /> No card needed to trial</span>
        </div>
      </main>
    </div>
  )
}
