import React, { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead, Card, Badge, Progress, Menu, Tabs, SearchInput, useToast, Modal, Field, Notice } from '../ui.jsx'
import { IcPlus, IcUsers, IcCalendar, IcEdit, IcTrash, IcEye, IcCopy, IcDownload, IcAlert } from '../icons.jsx'
import { BATCHES } from '../data.js'

const VIEWS = ['All', 'Active', 'Draft', 'Archived']

export default function Batches() {
  const toast = useToast()
  const [view, setView] = useState('All')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState(BATCHES)
  const [editing, setEditing] = useState(null)
  const [confirmDel, setConfirmDel] = useState(null)

  const list = useMemo(() => {
    return rows.filter((b) => {
      const okView = view === 'All' || (view === 'Active' ? b.status === 'active' : b.status === view.toLowerCase())
      const okQ = (b.name + b.code + b.tutor + b.subject).toLowerCase().includes(q.toLowerCase())
      return okView && okQ
    })
  }, [rows, view, q])

  const onAction = (b, label) => {
    if (label === 'Archive batch') {
      setRows((v) => v.map((x) => (x.id === b.id ? { ...x, status: 'archived' } : x)))
      toast(`${b.code} archived`)
    } else if (label === 'Duplicate batch') {
      setRows((v) => [...v, { ...b, id: `${b.id}-copy`, code: `${b.code}-C`, name: `${b.name} (copy)`, students: 0, status: 'draft' }])
      toast('Batch duplicated as draft')
    } else if (label === 'Delete batch') {
      setConfirmDel(b)
    } else if (label === 'Edit batch') {
      setEditing(b)
    } else {
      toast(`${label} · ${b.code}`)
    }
  }

  return (
    <>
      <PageHead
        eyebrow="Batch"
        title="Batches"
        sub="Every batch you run, its fill, fee collection and attendance in one place. Use the 3-dot menu on a card for edit, duplicate, archive and share actions."
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search batch, code, tutor" />
        <Link to="/enrollment" className="btn btn-primary"><IcPlus size={15} /> New batch</Link>
      </PageHead>

      <div className="toolbar" style={{ marginBottom: 16 }}>
        <Tabs items={VIEWS} value={view} onChange={setView} />
        <span className="spacer" />
        <span className="muted small">{list.length} of {rows.length} batches</span>
        <button className="btn btn-outline btn-sm" onClick={() => toast('Batch list exported as CSV')}>
          <IcDownload size={14} /> Export
        </button>
      </div>

      {list.length === 0 ? (
        <Card>
          <div className="empty">
            <strong style={{ color: 'var(--ink)' }}>No batches match this filter</strong>
            <span>Clear the search or switch the tab back to All.</span>
          </div>
        </Card>
      ) : (
        <div className="cardgrid">
          {list.map((b) => (
            <article className={`bcard ${b.status !== 'active' ? 'is-off' : ''}`} key={b.id}>
              <div className="bcard-top">
                <span className="bcard-swatch" style={{ background: b.accent }}>{b.subject.slice(0, 2).toUpperCase()}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Link to={`/batches/${b.id}`} className="bcard-name" style={{ color: 'inherit', textDecoration: 'none' }}>{b.name}</Link>
                  <div className="bcard-code">{b.code}</div>
                </div>
                <div className="dot-actions">
                  <Menu
                    items={[
                      { heading: 'Batch' },
                      { label: 'Open batch', icon: <IcEye size={14} /> },
                      { label: 'Edit batch', icon: <IcEdit size={14} /> },
                      { label: 'Duplicate batch', icon: <IcCopy size={14} /> },
                      '-',
                      { label: 'Share invite link', icon: <IcUsers size={14} /> },
                      { label: 'Export roster', icon: <IcDownload size={14} /> },
                      '-',
                      { label: 'Archive batch' },
                      { label: 'Delete batch', danger: true, icon: <IcTrash size={14} /> },
                    ]}
                    onPick={(label) => onAction(b, label)}
                  />
                </div>
              </div>

              <div className="bcard-meta">
                <div>
                  <div className="bm-k">Tutor</div>
                  <div className="bm-v">{b.tutor}</div>
                </div>
                <div>
                  <div className="bm-k">Exam</div>
                  <div className="bm-v">{b.exam}</div>
                </div>
                <div>
                  <div className="bm-k">Schedule</div>
                  <div className="bm-v">{b.schedule}</div>
                </div>
                <div>
                  <div className="bm-k">Room</div>
                  <div className="bm-v">{b.room}</div>
                </div>
              </div>

              <div className="bcard-bars">
                <div className="bar-line">
                  <span>Seats</span>
                  <Progress value={(b.students / b.capacity) * 100} tone="green" height={6} />
                  <b>{b.students}/{b.capacity}</b>
                </div>
                <div className="bar-line">
                  <span>Fees</span>
                  <Progress value={b.collected} tone="sand" height={6} />
                  <b>{b.collected}%</b>
                </div>
                <div className="bar-line">
                  <span>Attendance</span>
                  <Progress value={b.attendance} tone="green" height={6} />
                  <b>{b.attendance}%</b>
                </div>
              </div>

              <div className="bcard-foot">
                {b.status === 'active' ? <Badge tone="green" dot>Active</Badge> : <Badge tone="neutral">{b.status === 'draft' ? 'Draft' : 'Archived'}</Badge>}
                <span className="chip">{b.nextClass}</span>
                <span className="spacer" />
                <Link to={`/batches/${b.id}`} className="btn btn-soft btn-sm">Open</Link>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="mt">
        <Notice tone="sand" title="Default all-present attendance.">
          Each new batch starts with attendance pre-marked present, so a tutor only taps the students who are absent.
          Change that behaviour per batch in the batch settings.
        </Notice>
      </div>

      <Modal
        open={!!editing}
        title="Edit batch"
        sub={editing?.code}
        onClose={() => setEditing(null)}
        foot={
          <>
            <button className="btn btn-outline" onClick={() => setEditing(null)}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setRows((v) => v.map((x) => (x.id === editing.id ? editing : x)))
                toast('Batch updated')
                setEditing(null)
              }}
            >
              Save changes
            </button>
          </>
        }
      >
        {editing && (
          <div className="form-grid">
            <Field label="Batch name" required><input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
            <Field label="Batch code" required><input className="input" value={editing.code} onChange={(e) => setEditing({ ...editing, code: e.target.value })} /></Field>
            <Field label="Tutor"><input className="input" value={editing.tutor} onChange={(e) => setEditing({ ...editing, tutor: e.target.value })} /></Field>
            <Field label="Room"><input className="input" value={editing.room} onChange={(e) => setEditing({ ...editing, room: e.target.value })} /></Field>
            <Field label="Schedule" hint="Shown to students in the portal"><input className="input" value={editing.schedule} onChange={(e) => setEditing({ ...editing, schedule: e.target.value })} /></Field>
            <Field label="Monthly fee (BDT)"><input className="input" type="number" value={editing.fee} onChange={(e) => setEditing({ ...editing, fee: Number(e.target.value) })} /></Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!confirmDel}
        title="Delete this batch?"
        sub={`${confirmDel?.code} · ${confirmDel?.students} students enrolled`}
        onClose={() => setConfirmDel(null)}
        foot={
          <>
            <button className="btn btn-outline" onClick={() => setConfirmDel(null)}>Keep batch</button>
            <button
              className="btn btn-danger"
              onClick={() => {
                setRows((v) => v.filter((x) => x.id !== confirmDel.id))
                toast('Batch deleted')
                setConfirmDel(null)
              }}
            >
              <IcTrash size={14} /> Delete permanently
            </button>
          </>
        }
      >
        <Notice tone="red" title="This cannot be undone.">
          Deleting removes the roster, attendance history and fee ledger for this batch. Archive it instead if you only
          want it out of the active list.
        </Notice>
      </Modal>
    </>
  )
}
