import React, { useState } from 'react'
import { PageHead, Card, Badge, useToast, Notice, Switch, Modal, Field } from '../ui.jsx'
import { IcLink, IcCheck, IcKey, IcPlus, IcSwap, IcAlert } from '../icons.jsx'

const CONNECTORS = [
  { id: 'c1', name: 'bKash Merchant', kind: 'Payments', desc: 'Auto-match TrxID to student invoices', state: 'Connected', since: '12 Nov 2026', events: '341 payments matched' },
  { id: 'c2', name: 'Nagad Business', kind: 'Payments', desc: 'Second wallet reconciliation', state: 'Connected', since: '20 Nov 2026', events: '118 payments matched' },
  { id: 'c3', name: 'SMS Gateway BD', kind: 'Messaging', desc: 'Fee reminders and absence alerts', state: 'Connected', since: '02 Oct 2026', events: '1,284 messages sent' },
  { id: 'c4', name: 'Google Sheets', kind: 'Export', desc: 'Nightly ledger export to a sheet', state: 'Not connected', since: '-', events: 'No runs yet' },
  { id: 'c5', name: 'Zoom', kind: 'Classes', desc: 'Auto-create meeting links for online batches', state: 'Not connected', since: '-', events: 'No runs yet' },
]

export default function Connector() {
  const [open, setOpen] = useState(null)
  const [auto, setAuto] = useState({ c1: true, c2: true, c3: true })
  const toast = useToast()

  return (
    <>
      <PageHead
        eyebrow="Settings"
        title="Connector"
        sub="External services Okass talks to. Each connector is scoped to the data it needs and nothing more."
      >
        <button className="btn btn-primary btn-sm" onClick={() => toast('Connector catalog opened')}><IcPlus size={14} /> Add connector</button>
      </PageHead>

      <Notice tone="green" title="3 connectors live">
        bKash and Nagad reconcile every 15 minutes. If a TrxID cannot be matched, the payment lands in the review queue instead of failing silently.
      </Notice>

      <div className="grid g4 mt">
        <div className="stat"><div className="st-label"><span>Connected</span></div><div className="st-val num">3</div><div className="st-foot"><span>of 5 available</span></div></div>
        <div className="stat"><div className="st-label"><span>Events today</span></div><div className="st-val num">46</div><div className="st-foot"><span className="trend" data-up="true">▲ 8</span><span>vs yesterday</span></div></div>
        <div className="stat"><div className="st-label"><span>Failed deliveries</span></div><div className="st-val num">0</div><div className="st-foot"><span>Last 7 days</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Sync health</span></div><div className="st-val num">100<small>%</small></div><div className="st-foot"><span>All handshakes healthy</span></div></div>
      </div>

      <div className="grid split-2 mt">
        <Card title="Connectors" sub="Install once, toggle behaviour per connector">
          {CONNECTORS.map((c) => (
            <div className="plan-row" key={c.id}>
              <div className="pm-badge">{c.name.slice(0, 2).toUpperCase()}</div>
              <div className="flex-1">
                <div className="row" style={{ gap: 8 }}>
                  <span className="lr-t">{c.name}</span>
                  <Badge tone={c.state === 'Connected' ? 'green' : 'neutral'} dot>{c.state}</Badge>
                </div>
                <div className="lr-s">{c.desc}</div>
                <div className="lr-s">{c.kind} · {c.events}</div>
              </div>
              {c.state === 'Connected' ? (
                <div className="stack" style={{ alignItems: 'flex-end', gap: 6 }}>
                  <div className="row" style={{ gap: 8 }}>
                    <span className="small muted">Auto</span>
                    <Switch checked={!!auto[c.id]} onChange={(v) => { setAuto((s) => ({ ...s, [c.id]: v })); toast(c.name + (v ? ' auto-sync on' : ' auto-sync off')) }} />
                  </div>
                  <button className="btn btn-ghost btn-sm" onClick={() => setOpen(c)}>Manage</button>
                </div>
              ) : (
                <button className="btn btn-outline btn-sm" onClick={() => { setOpen(c) }}><IcLink size={13} /> Connect</button>
              )}
            </div>
          ))}
        </Card>

        <div className="stack">
          <Card title="Event log" sub="Last few deliveries">
            {[
              ['bKash', 'payment.matched', 'BK8827411 · BDT 2,400', 'ok'],
              ['SMS Gateway', 'message.sent', 'absence alert · 3 guardians', 'ok'],
              ['Nagad', 'payment.unmatched', 'NG4419203 · review queue', 'warn'],
              ['bKash', 'payment.matched', 'BK8827109 · BDT 2,400', 'ok'],
            ].map(([src, ev, detail, st], i) => (
              <div className="list-row" key={i}>
                <span className="dot" data-tone={st === 'ok' ? 'green' : 'sand'} />
                <div className="flex-1">
                  <div className="lr-t">{ev}</div>
                  <div className="lr-s">{src} · {detail}</div>
                </div>
                <span className="small muted">now</span>
              </div>
            ))}
          </Card>
          <Card title="Security notes" sub="What each connector can read">
            <div className="row" style={{ gap: 6, alignItems: 'flex-start' }}>
              <IcAlert size={14} />
              <p className="small muted" style={{ margin: 0 }}>
                Connectors never receive student phone numbers, only the reference IDs needed to post a receipt. Revoking a connector deletes its stored token within 60 seconds.
              </p>
            </div>
            <div className="row-wrap mt-s">
              <Badge tone="neutral"><IcKey size={11} /> Scoped tokens</Badge>
              <Badge tone="neutral">No PII export</Badge>
              <Badge tone="green" dot>Rotated 30 days</Badge>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={!!open}
        title={open ? open.name : ''}
        sub={open ? `${open.kind} connector · ${open.state}` : ''}
        onClose={() => setOpen(null)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button>
            {open && open.state === 'Connected' && (
              <button className="btn btn-danger" onClick={() => { setOpen(null); toast(open.name + ' disconnected') }}><IcSwap size={14} /> Disconnect</button>
            )}
            <button className="btn btn-primary" onClick={() => { setOpen(null); toast(open ? open.name + ' settings saved' : '') }}>
              <IcCheck size={14} /> Save
            </button>
          </>
        }
      >
        {open && (
          <>
            <div className="kv">
              <div><span>Status</span><b>{open.state}</b></div>
              <div><span>Connected since</span><b>{open.since}</b></div>
              <div><span>Events</span><b>{open.events}</b></div>
              <div><span>Scope</span><b>{open.kind === 'Payments' ? 'Read transactions, write receipts' : open.kind === 'Messaging' ? 'Send SMS only' : 'Write export file'}</b></div>
            </div>
            <div className="divider" />
            <Field label="Callback URL" hint="Where Okass posts events"><input className="input" defaultValue="https://api.okass.app/hooks/bkash" /></Field>
            <p className="small muted mt-s">Rotating the token signs the connector out of Okass until it is reconnected.</p>
          </>
        )}
      </Modal>
    </>
  )
}
