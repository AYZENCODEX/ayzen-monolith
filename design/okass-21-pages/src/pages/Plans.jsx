import React, { useState } from 'react'
import { PageHead, Card, Badge, Progress, useToast, Notice } from '../ui.jsx'
import { IcCheck, IcArrowR, IcUsers, IcSpark } from '../icons.jsx'

const PLANS = [
  { name: 'Lite', price: 625, cap: 50, note: 'Half of Go. Same core, smaller batch.', feats: ['50 students', '4 batches', 'Attendance + fees', 'Student portal'] },
  { name: 'Go', price: 1250, cap: 50, note: 'The default for one-room coachings.', feats: ['50 students', 'Unlimited batches', 'bKash reconcile', 'SMS receipts', 'Syllabus tracker'] },
  { name: 'Go+', price: 1750, cap: 50, note: 'Go with multi-tutor access.', feats: ['50 students', 'Multi-tutor', 'Test analytics', 'Request workflow'] },
  { name: 'Go Premium', price: 3000, cap: 100, note: 'Double the seats, no extra module.', feats: ['100 students', 'Everything in Go+', 'Priority support'] },
  { name: 'XP', price: 2500, cap: 200, note: 'For 2–3 branch coachings.', feats: ['200 students', 'Branch roll-up', 'Admin portal', 'Backup class pool'] },
  { name: 'XP+', price: 3500, cap: 200, note: 'XP plus revenue reporting.', feats: ['200 students', 'Revenue ledger', 'Payout settings'] },
  { name: 'Hexa', price: 3750, cap: 300, note: 'Largest single-centre plan.', feats: ['300 students', 'All modules', 'Developer keys'] },
  { name: 'Hexa+', price: 5250, cap: 300, note: 'Hexa with connectors and SLA.', feats: ['300 students', 'Connectors', 'SLA support'] },
]

export default function Plans() {
  const toast = useToast()
  return (
    <>
      <PageHead
        eyebrow="Subscription"
        title="Plans"
        sub="Flat monthly pricing in BDT. No per-student multiplier and no hidden module fees."
      >
        <Badge tone="green" dot>Current: Lite · 32/50 students</Badge>
      </PageHead>

      <Notice tone="sand" title="You are on Lite">
        32 of 50 seats used. Lite is half of Go for one batch at a time; upgrading keeps every existing record, nothing is migrated or lost.
      </Notice>

      <Card className="mt" title="Your usage this cycle" sub="Resets on 01 Jan 2027">
        <div className="grid g3">
          <div>
            <div className="spread"><span className="small muted">Students</span><b className="num small">32 / 50</b></div>
            <Progress value={64} height={8} tone="sand" />
          </div>
          <div>
            <div className="spread"><span className="small muted">Batches</span><b className="num small">4 / 4</b></div>
            <Progress value={100} height={8} tone="sand" />
          </div>
          <div>
            <div className="spread"><span className="small muted">SMS sent</span><b className="num small">184 / 300</b></div>
            <Progress value={61} height={8} />
          </div>
        </div>
      </Card>

      <div className="plan-grid mt">
        {PLANS.map((p) => {
          const current = p.name === 'Lite'
          return (
            <div className="plan-card" data-current={current} key={p.name}>
              <div className="row">
                <div className="plan-name">{p.name}</div>
                {current ? <Badge tone="green" dot>Current</Badge> : p.name === 'Go' ? <Badge tone="sand">Best value</Badge> : null}
              </div>
              <div className="plan-price"><span className="cur">BDT</span><b className="num">{p.price.toLocaleString()}</b><span className="per">/mo</span></div>
              <div className="plan-note">{p.note}</div>
              <div className="divider" />
              <ul className="plan-feats">
                {p.feats.map((f) => (
                  <li key={f}><IcCheck size={13} /> {f}</li>
                ))}
              </ul>
              <div className="spread mt">
                <div className="row"><IcUsers size={13} /><span className="small muted">{p.cap} students</span></div>
                <button
                  className={current ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'}
                  onClick={() => toast(current ? 'You are already on ' + p.name : 'Upgrade to ' + p.name + ' requested')}
                >
                  {current ? 'Current plan' : <>Upgrade <IcArrowR size={13} /></>}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <Card className="mt" title="Included in every plan" sub="No module is sold separately">
        <div className="perm-grid">
          {[
            ['Attendance with all-present default', 'Teacher taps only absences.'],
            ['Batch cards with 3-dot actions', 'Archive, duplicate, message, enroll.'],
            ['Student quick view + full detail', 'Side panel from any list.'],
            ['Pre-absence + backup class', 'Seat held, slot offered automatically.'],
            ['bKash / Nagad reconcile', 'TrxID matching, receipts by SMS.'],
            ['Student portal + invite signup', 'One link per batch.'],
          ].map(([t, s]) => (
            <div className="role-row" key={t}>
              <div className="role-t"><IcSpark size={12} /> {t}</div>
              <div className="role-p">{s}</div>
            </div>
          ))}
        </div>
      </Card>
    </>
  )
}
