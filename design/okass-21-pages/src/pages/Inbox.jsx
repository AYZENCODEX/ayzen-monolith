import React, { useState } from 'react'
import { PageHead, Card, Badge, Av, useToast } from '../ui.jsx'
import { IcSearch, IcSend, IcMail, IcCheck } from '../icons.jsx'
import { INBOX } from '../data.js'

export default function Inbox() {
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState(INBOX[0].id)
  const [reply, setReply] = useState('')
  const [sent, setSent] = useState([])
  const toast = useToast()
  const list = INBOX.filter((m) => (m.from + m.subject).toLowerCase().includes(q.toLowerCase()))
  const mail = INBOX.find((m) => m.id === openId) || INBOX[0]

  const send = () => {
    if (!reply.trim()) return
    setSent((s) => [...s, reply.trim()])
    setReply('')
    toast('Reply sent to student')
  }

  return (
    <>
      <PageHead
        eyebrow="Batch · Communication"
        title="Inbox"
        sub="Student and guardian messages land here. Fee receipts, leave notes and doubts all in one thread per person."
      >
        <div className="search-wrap" style={{ width: 240 }}>
          <IcSearch size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search messages" />
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => toast('New message composer opened')}><IcSend size={14} /> Compose</button>
      </PageHead>

      <div className="mail-wrap">
        <div className="card">
          <div className="mail-wrap" style={{ display: 'block' }}>
            {list.map((m) => (
              <button
                key={m.id}
                className="mail-row"
                data-on={m.id === openId}
                onClick={() => setOpenId(m.id)}
                style={{ width: '100%', textAlign: 'left' }}
              >
                {m.unread && <span className="unread-pip" />}
                <Av initials={m.initials} size="sm" tone={m.tone} />
                <div className="flex-1">
                  <div className="mail-from">{m.from}</div>
                  <div className="mail-sub">{m.subject}</div>
                  <div className="mail-prev">{m.preview}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="mail-time">{m.time}</div>
                  <Badge tone={m.tag === 'Finance' ? 'sand' : 'neutral'}>{m.tag}</Badge>
                </div>
              </button>
            ))}
          </div>
        </div>

        <Card
          title={mail.subject}
          sub={`${mail.from} · ${mail.role}`}
          actions={<Badge tone="green" dot>Student</Badge>}
          bodyPad={false}
        >
          <div className="reader-head">
            <Av initials={mail.initials} size="md" tone={mail.tone} />
            <div className="flex-1">
              <div className="lr-t">{mail.from}</div>
              <div className="lr-s">{mail.time} · via student portal</div>
            </div>
            <Badge tone="neutral">{mail.tag}</Badge>
          </div>
          <div className="reader-body">
            <p>{mail.preview}</p>
            <p className="small muted">Assalamu alaikum. My guardian will visit the office on Sunday if the receipt needs a stamp.</p>
          </div>
          {sent.map((s, i) => (
            <div className="reader-body" key={i} data-mine="true" style={{ background: 'var(--mint-soft)' }}>
              <p>{s}</p>
              <p className="small muted">You · just now</p>
            </div>
          ))}
          <div className="reply-box">
            <textarea className="textarea" rows={3} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={`Reply to ${mail.from.split(' ')[0]}…`} />
            <div className="row">
              <span className="small muted">Replies are delivered to the student portal and by SMS.</span>
              <div className="flex-1" />
              <button className="btn btn-primary btn-sm" onClick={send}><IcSend size={14} /> Send reply</button>
            </div>
          </div>
        </Card>
      </div>
    </>
  )
}
