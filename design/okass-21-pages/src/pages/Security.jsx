import React, { useState } from 'react'
import { PageHead, Card, Badge, useToast, Switch, Notice, Field, Modal } from '../ui.jsx'
import { IcShield, IcKey, IcDevice, IcCheck, IcTrash, IcAlert } from '../icons.jsx'

const SESSIONS = [
  { id: 's1', device: 'MacBook Pro · Chrome', where: 'Dhaka, BD', ip: '103.108.xx.14', when: 'Active now', current: true },
  { id: 's2', device: 'iPhone 14 · Safari', where: 'Dhaka, BD', ip: '103.108.xx.14', when: '2 hours ago', current: false },
  { id: 's3', device: 'Windows 11 · Edge', where: 'Chattogram, BD', ip: '119.30.xx.88', when: '6 days ago', current: false },
]

export default function Security() {
  const [twofa, setTwofa] = useState(true)
  const [sms, setSms] = useState(true)
  const [pwd, setPwd] = useState(false)
  const toast = useToast()

  return (
    <>
      <PageHead eyebrow="Settings" title="Security" sub="Owner account protections. Changes here affect sign-in for every administrator.">
        <Badge tone="green" dot>2FA enabled</Badge>
      </PageHead>

      <Notice tone="green" title="Your account is protected">
        Two-factor is on, and a passkey is registered on your iPhone. Recovery codes were last downloaded on 02 Dec 2026.
      </Notice>

      <div className="grid split-2 mt">
        <div className="stack">
          <Card title="Two-factor authentication" sub="Required for administrator sign-in">
            <div className="list-row">
              <IcDevice size={16} />
              <div className="flex-1"><div className="lr-t">Authenticator app</div><div className="lr-s">Google Authenticator · added 14 Nov</div></div>
              <Switch checked={twofa} onChange={(v) => { setTwofa(v); toast(v ? '2FA on' : '2FA off · not recommended') }} />
            </div>
            <div className="list-row">
              <IcDevice size={16} />
              <div className="flex-1"><div className="lr-t">Passkey</div><div className="lr-s">iPhone 14 · Face ID</div></div>
              <Badge tone="green">Registered</Badge>
            </div>
            <div className="list-row">
              <IcDevice size={16} />
              <div className="flex-1"><div className="lr-t">SMS fallback</div><div className="lr-s">+880 17xx-xxxxxx</div></div>
              <Switch checked={sms} onChange={setSms} />
            </div>
            <button className="btn btn-outline btn-block mt" onClick={() => toast('New recovery codes generated')}>Regenerate recovery codes</button>
          </Card>

          <Card title="Password" sub="Last changed 3 months ago">
            <p className="small muted">A 14-character passphrase is recommended. Okass rejects any password found in a public breach list.</p>
            <button className="btn btn-primary btn-block mt" onClick={() => setPwd(true)}><IcKey size={14} /> Change password</button>
          </Card>
        </div>

        <div className="stack">
          <Card title="Active sessions" sub="3 devices signed in" bodyPad={false}>
            {SESSIONS.map((s) => (
              <div className="list-row" key={s.id} style={{ padding: '12px 16px' }}>
                <IcDevice size={15} />
                <div className="flex-1">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="lr-t">{s.device}</span>
                    {s.current && <Badge tone="green">This device</Badge>}
                  </div>
                  <div className="lr-s">{s.where} · {s.ip} · {s.when}</div>
                </div>
                {!s.current && (
                  <button className="btn btn-ghost btn-sm" onClick={() => toast('Session revoked')}><IcTrash size={13} /> Revoke</button>
                )}
              </div>
            ))}
            <div className="card-foot">
              <span className="small muted">Revoking signs that device out immediately.</span>
              <div className="flex-1" />
              <button className="btn btn-danger btn-sm" onClick={() => toast('All other sessions revoked')}>Revoke all others</button>
            </div>
          </Card>

          <Card title="Workspace rules" sub="Applied to every member">
            <div className="list-row">
              <div className="flex-1"><div className="lr-t">Require 2FA for admins</div><div className="lr-s">Cannot be disabled on the owner account</div></div>
              <Badge tone="green" dot>On</Badge>
            </div>
            <div className="list-row">
              <div className="flex-1"><div className="lr-t">5-minute idle lock</div><div className="lr-s">Re-auth needed after inactivity</div></div>
              <Badge tone="green" dot>On</Badge>
            </div>
            <div className="list-row">
              <div className="flex-1"><div className="lr-t">IP allow list</div><div className="lr-s">Off · any location can sign in</div></div>
              <Badge tone="neutral">Off</Badge>
            </div>
            <div className="row mt-s" style={{ gap: 6 }}>
              <IcAlert size={13} />
              <span className="small muted">Turning off idle lock is not allowed while a developer key exists.</span>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={pwd}
        title="Change password"
        sub="You will be signed out of every other device."
        onClose={() => setPwd(false)}
        foot={
          <>
            <button className="btn btn-ghost" onClick={() => setPwd(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={() => { setPwd(false); toast('Password updated · other sessions signed out') }}><IcCheck size={14} /> Update password</button>
          </>
        }
      >
        <div className="stack">
          <Field label="Current password" required><input className="input" type="password" /></Field>
          <Field label="New password" required hint="At least 14 characters"><input className="input" type="password" /></Field>
          <Field label="Confirm new password" required><input className="input" type="password" /></Field>
        </div>
      </Modal>
    </>
  )
}
