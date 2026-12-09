import React, { useState } from 'react'
import { PageHead, Card, Badge, useToast, Modal, Field, Notice, Switch } from '../ui.jsx'
import { IcPlus, IcEdit, IcStar, IcTrash, IcCheck } from '../icons.jsx'

const METHODS = [
  { id: 'pm1', kind: 'bKash', number: '01712-345678', holder: 'Okass Coaching Centre', primary: true, auto: true, used: 341 },
  { id: 'pm2', kind: 'Nagad', number: '01890-112233', holder: 'Okass Coaching Centre', primary: false, auto: true, used: 118 },
  { id: 'pm3', kind: 'Bank', number: 'City Bank · 1402 9930 4412', holder: 'Okass Coaching Centre', primary: false, auto: false, used: 22 },
  { id: 'pm4', kind: 'Cash', number: 'Front desk counter', holder: 'Office', primary: false, auto: false, used: 57 },
]

export default function PaymentMethod() {
  const [open, setOpen] = useState(false)
  const [auto, setAuto] = useState({ pm1: true, pm2: true })
  const toast = useToast()

  return (
    <>
      <PageHead
        eyebrow="Finance"
        title="Payment method"
        sub="Where student money lands. The primary method is printed on every invoice and receipt."
      >
        <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><IcPlus size={14} /> Add method</button>
      </PageHead>

      <Notice tone="green" title="bKash is your primary collection channel">
        74% of December fees came in through bKash. Reconciliation runs every 15 minutes against the merchant API.
      </Notice>

      <div className="grid split-2 mt">
        <Card title="Connected methods" sub="4 methods · 3 online, 1 cash">
          {METHODS.map((m) => (
            <div className="plan-row" key={m.id}>
              <div className="pm-badge">{m.kind.slice(0, 2).toUpperCase()}</div>
              <div className="flex-1">
                <div className="row" style={{ gap: 8 }}>
                  <span className="lr-t">{m.kind}</span>
                  {m.primary && <Badge tone="green" dot>Primary</Badge>}
                </div>
                <div className="lr-s">{m.number} · {m.holder}</div>
                <div className="lr-s">{m.used} payments received</div>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end', gap: 6 }}>
                {m.kind !== 'Cash' && (
                  <div className="row" style={{ gap: 8 }}>
                    <span className="small muted">Auto-reconcile</span>
                    <Switch checked={!!auto[m.id]} onChange={(v) => { setAuto((s) => ({ ...s, [m.id]: v })); toast(v ? 'Auto-reconcile on' : 'Auto-reconcile off') }} />
                  </div>
                )}
                <div className="row" style={{ gap: 2 }}>
                  {!m.primary && <button className="icon-btn" aria-label="Make primary" onClick={() => toast(m.kind + ' set as primary')}><IcStar size={14} /></button>}
                  <button className="icon-btn" aria-label="Edit method" onClick={() => setOpen(true)}><IcEdit size={14} /></button>
                  <button className="icon-btn" aria-label="Remove method" onClick={() => toast(m.kind + ' removed')}><IcTrash size={14} /></button>
                </div>
              </div>
            </div>
          ))}
        </Card>

        <div className="stack">
          <Card title="Payout settings" sub="When collected money moves to your account">
            <div className="kv">
              <div><span>Settlement</span><b>Daily at 10:00 PM</b></div>
              <div><span>Destination</span><b>City Bank · 1402 9930 4412</b></div>
              <div><span>Minimum payout</span><b>BDT 1,000</b></div>
              <div><span>Fees</span><b>1.5% bKash · 1.4% Nagad</b></div>
            </div>
            <button className="btn btn-outline btn-block mt" onClick={() => toast('Settlement schedule updated')}>Change schedule</button>
          </Card>
          <Card title="This month" sub="December 2026">
            <div className="row-wrap">
              <Badge tone="green" dot>BDT 58,400 collected</Badge>
              <Badge tone="neutral">BDT 875 in gateway fees</Badge>
              <Badge tone="sand">BDT 9,600 outstanding</Badge>
            </div>
            <p className="small muted mt-s">Gateway fees are netted before settlement. Cash entries are never netted.</p>
          </Card>
        </div>
      </div>

      <Card className="mt" title="Method rules" sub="What each channel allows">
        <div className="perm-grid">
          <div className="role-row"><div className="role-t">bKash / Nagad</div><div className="role-p">Auto-matched by TrxID. Unmatched entries stay in a review queue for 48 hours.</div></div>
          <div className="role-row"><div className="role-t">Bank transfer</div><div className="role-p">Matched manually against the deposit slip photo uploaded by the guardian.</div></div>
          <div className="role-row"><div className="role-t">Cash</div><div className="role-p">Front desk entry only. Requires an office staff role and a printed receipt.</div></div>
        </div>
      </Card>

      <Modal
        open={open}
        title="Add a payment method"
        sub="Only methods verified in your name can be used for collection."
        onClose={() => setOpen(false)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => { setOpen(false); toast('Method added and verification SMS sent') }}>
              <IcCheck size={14} /> Save method
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Channel" required><select className="select"><option>bKash</option><option>Nagad</option><option>Bank</option><option>Cash</option></select></Field>
          <Field label="Account number" required><input className="input" placeholder="01XXXXXXXXX" /></Field>
          <Field label="Account holder" required><input className="input" defaultValue="Okass Coaching Centre" /></Field>
          <Field label="Set as primary" hint="Printed on invoices"><Switch checked={false} onChange={() => {}} label="Use for new invoices" /></Field>
        </div>
      </Modal>
    </>
  )
}
