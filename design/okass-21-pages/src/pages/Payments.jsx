import React, { useState } from 'react'
import { PageHead, Card, Badge, StatusPill, Av, useToast, Tabs, SearchInput, Menu, Modal, Field } from '../ui.jsx'
import { Donut } from '../charts.jsx'
import { IcCash, IcReceipt, IcDownload, IcPlus, IcFilter, IcSend } from '../icons.jsx'
import { PAYMENTS, INVOICES, COLLECTION_BY_METHOD, BATCHES } from '../data.js'

export default function Payments() {
  const [tab, setTab] = useState('Payments')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const toast = useToast()
  const collected = PAYMENTS.filter((p) => p.status === 'Paid').reduce((s, p) => s + p.amount, 0)
  const rows = (tab === 'Payments' ? PAYMENTS : INVOICES).filter((r) =>
    (r.student + (r.trx || r.id) + (r.method || '')).toLowerCase().includes(q.toLowerCase())
  )

  return (
    <>
      <PageHead
        eyebrow="Finance"
        title="Payments"
        sub="bKash, Nagad and cash receipts in one ledger. Every entry carries a TrxID so a guardian query can be settled in seconds."
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search student or TrxID" />
        <button className="btn btn-outline btn-sm" onClick={() => toast('Ledger exported as CSV')}><IcDownload size={14} /> Export</button>
        <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><IcPlus size={14} /> Record payment</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat" data-accent="true"><div className="st-label"><IcCash size={14} /><span>Collected</span></div><div className="st-val num">58,400</div><div className="st-foot"><span className="trend" data-up="true">▲ 12%</span><span>December</span></div></div>
        <div className="stat"><div className="st-label"><IcReceipt size={14} /><span>Outstanding</span></div><div className="st-val num">9,600</div><div className="st-foot"><span>4 invoices due</span></div></div>
        <div className="stat"><div className="st-label"><span>Receipts issued</span></div><div className="st-val num">28</div><div className="st-foot"><span>Auto-sent on payment</span></div></div>
        <div className="stat"><div className="st-label"><span>Avg. fee</span></div><div className="st-val num">2,086</div><div className="st-foot"><span>BDT per student</span></div></div>
      </div>

      <div className="grid split-2 mt">
        <Card
          title={tab === 'Payments' ? 'Payment ledger' : 'Invoices'}
          sub={tab === 'Payments' ? 'Latest 10 entries' : 'December 2026 cycle'}
          actions={<Tabs items={['Payments', 'Invoices']} value={tab} onChange={setTab} />}
          bodyPad={false}
        >
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Student</th>
                  {tab === 'Payments' ? <><th>Method</th><th>TrxID</th><th>Date</th></> : <><th>Period</th><th>Due</th><th>Issued</th></>}
                  <th className="t-right">Amount</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="row">
                        <Av initials={r.initials} size="sm" tone={r.tone} />
                        <div>
                          <div className="lr-t">{r.student}</div>
                          <div className="lr-s">{r.batch}</div>
                        </div>
                      </div>
                    </td>
                    {tab === 'Payments' ? (
                      <><td><Badge tone={r.method === 'bKash' ? 'sand' : 'neutral'}>{r.method}</Badge></td><td className="num small">{r.trx}</td><td className="small">{r.date}</td></>
                    ) : (
                      <><td className="small">{r.period}</td><td className="small">{r.due}</td><td className="small">{r.issued}</td></>
                    )}
                    <td className="t-right num"><b>{r.amount.toLocaleString()}</b></td>
                    <td><StatusPill status={r.status} /></td>
                    <td className="t-right">
                      <Menu
                        label="Payment actions"
                        items={[
                          { label: 'View receipt' },
                          { label: 'Resend SMS receipt', icon: <IcSend size={14} /> },
                          '-',
                          { label: tab === 'Payments' ? 'Reverse entry' : 'Send reminder', danger: tab === 'Payments' },
                        ]}
                        onPick={(l) => toast(l)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="small muted">Showing {rows.length} entries · reconciled to 09 Dec 2026</span>
            <div className="flex-1" />
            <span className="chip">{tab === 'Payments' ? 'Auto-reconciled via bKash API' : 'Invoices generated monthly'}</span>
          </div>
        </Card>

        <div className="stack">
          <Card title="Collection by method" sub="December 2026 · BDT 58,400">
            <Donut data={COLLECTION_BY_METHOD} centerValue="58.4k" centerLabel="Collected" />
          </Card>
          <Card title="Due this week" sub="Invoices crossing their due date">
            {INVOICES.filter((i) => i.status !== 'Paid').slice(0, 4).map((i) => (
              <div className="list-row" key={i.id}>
                <div className="flex-1">
                  <div className="lr-t">{i.student}</div>
                  <div className="lr-s">{i.id} · due {i.due}</div>
                </div>
                <b className="num small">{i.amount.toLocaleString()}</b>
                <StatusPill status={i.status} />
              </div>
            ))}
            <button className="btn btn-soft btn-block mt" onClick={() => toast('Reminders queued for 4 guardians')}>Send reminders</button>
          </Card>
        </div>
      </div>

      <Modal
        open={open}
        title="Record a payment"
        sub="Use the TrxID exactly as shown in the guardian's bKash confirmation SMS."
        onClose={() => setOpen(false)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => { setOpen(false); toast('Payment recorded and receipt sent') }}>Save payment</button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Student" required><input className="input" placeholder="Search by name or roll" /></Field>
          <Field label="Batch" required><select className="select">{[...BATCHES.map((b) => b.name)]}</select></Field>
          <Field label="Amount (BDT)" required><input className="input" defaultValue="2400" /></Field>
          <Field label="Method" required><select className="select"><option>bKash</option><option>Nagad</option><option>Cash</option><option>Bank transfer</option></select></Field>
          <Field label="TrxID" hint="8–12 characters from the payment SMS"><input className="input" placeholder="BK8827411" /></Field>
          <Field label="Received on"><input className="input" type="date" defaultValue="2026-12-09" /></Field>
        </div>
      </Modal>
    </>
  )
}
