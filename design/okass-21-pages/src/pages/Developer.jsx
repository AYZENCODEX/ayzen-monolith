import React, { useState } from 'react'
import { PageHead, Card, Badge, useToast, Notice, Switch, Tabs } from '../ui.jsx'
import { IcKey, IcCopy, IcEye, IcTrash, IcPlus, IcCode } from '../icons.jsx'

const KEYS = [
  { id: 'dk1', name: 'Attendance sync (test)', prefix: 'ok_live_8f2a', created: '02 Dec 2026', last: '09 Dec · 2 min ago', scope: 'Read attendance', active: true },
  { id: 'dk2', name: 'Invoice export', prefix: 'ok_live_31c9', created: '18 Nov 2026', last: '07 Dec · 14:20', scope: 'Read payments', active: true },
  { id: 'dk3', name: 'Old portal bridge', prefix: 'ok_live_00bb', created: '04 Aug 2026', last: 'Never used', scope: 'Read students', active: false },
]

export default function Developer() {
  const [tab, setTab] = useState('Keys')
  const [reveal, setReveal] = useState('')
  const toast = useToast()

  return (
    <>
      <PageHead
        eyebrow="Settings"
        title="Developer key"
        sub="Scoped API keys for your own tooling. Keys are shown once and can be revoked at any time."
      >
        <Tabs items={['Keys', 'Webhooks', 'Logs']} value={tab} onChange={setTab} />
        <button className="btn btn-primary btn-sm" onClick={() => toast('New key created · copy it now')}><IcPlus size={14} /> Create key</button>
      </PageHead>

      <Notice tone="sand" title="Keys carry real access">
        A key can read every student record in its scope. Treat it like a password and never ship it in a browser bundle.
      </Notice>

      {tab === 'Keys' && (
        <Card className="mt" title="API keys" sub="3 keys · 2 active" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Name</th><th>Key</th><th>Scope</th><th>Created</th><th>Last used</th><th>State</th><th /></tr></thead>
              <tbody>
                {KEYS.map((k) => (
                  <tr key={k.id}>
                    <td><b>{k.name}</b></td>
                    <td>
                      <span className="code-chip">{reveal === k.id ? `${k.prefix}9d72c4e1b0a8` : `${k.prefix}••••••••`}</span>
                    </td>
                    <td><Badge tone="neutral">{k.scope}</Badge></td>
                    <td className="small">{k.created}</td>
                    <td className="small muted">{k.last}</td>
                    <td><Badge tone={k.active ? 'green' : 'red'} dot>{k.active ? 'Active' : 'Revoked'}</Badge></td>
                    <td className="t-right">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 2 }}>
                        <button className="icon-btn" aria-label="Reveal key" onClick={() => { setReveal(reveal === k.id ? '' : k.id); toast('Key revealed · copy now') }}><IcEye size={14} /></button>
                        <button className="icon-btn" aria-label="Copy key" onClick={() => toast('Key copied')}><IcCopy size={14} /></button>
                        <button className="icon-btn" aria-label="Revoke key" onClick={() => toast(k.name + ' revoked')}><IcTrash size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="small muted">Revoking a key takes effect within 30 seconds across all endpoints.</span>
            <div className="flex-1" />
            <span className="chip"><IcCode size={12} /> v1 API · rest.okass.app</span>
          </div>
        </Card>
      )}

      {tab === 'Webhooks' && (
        <Card className="mt" title="Webhooks" sub="Events pushed to your endpoint with an HMAC signature">
          {[
            ['payment.received', 'https://hooks.okass.app/pay', 'On', '142 deliveries'],
            ['attendance.saved', 'https://hooks.okass.app/att', 'On', '88 deliveries'],
            ['student.enrolled', 'https://hooks.okass.app/enr', 'Off', '6 deliveries'],
          ].map(([ev, url, st, count]) => (
            <div className="list-row" key={ev}>
              <div className="flex-1">
                <div className="lr-t">{ev}</div>
                <div className="lr-s code">{url}</div>
              </div>
              <span className="small muted">{count}</span>
              <Switch checked={st === 'On'} onChange={() => toast(ev + ' toggled')} />
            </div>
          ))}
          <button className="btn btn-soft btn-block mt" onClick={() => toast('Endpoint added')}>Add endpoint</button>
        </Card>
      )}

      {tab === 'Logs' && (
        <Card className="mt" title="Recent API calls" sub="Last 24 hours · 1,204 requests" bodyPad={false}>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Time</th><th>Method</th><th>Path</th><th>Key</th><th>Status</th><th className="t-right">ms</th></tr></thead>
              <tbody>
                {[
                  ['06:31:02', 'GET', '/v1/attendance?batch=b1', 'Attendance sync', 200, 84],
                  ['06:31:01', 'GET', '/v1/students?batch=b1', 'Attendance sync', 200, 112],
                  ['06:28:44', 'POST', '/v1/payments', 'Invoice export', 201, 231],
                  ['06:11:09', 'GET', '/v1/payments?month=12', 'Invoice export', 200, 96],
                  ['05:58:30', 'GET', '/v1/students', 'Old portal bridge', 401, 12],
                ].map((r, i) => (
                  <tr key={i}>
                    <td className="num small">{r[0]}</td>
                    <td><Badge tone={r[1] === 'GET' ? 'neutral' : 'green'}>{r[1]}</Badge></td>
                    <td className="code small">{r[2]}</td>
                    <td className="small">{r[3]}</td>
                    <td><Badge tone={r[4] < 300 ? 'green' : 'red'}>{r[4]}</Badge></td>
                    <td className="t-right num small">{r[5]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span className="small muted">401s come from a revoked key. Rotate it before the client retries.</span>
          </div>
        </Card>
      )}
    </>
  )
}
