import React, { useState } from 'react'
import { PageHead, Card, Badge, Av, useToast, Tabs, SearchInput } from '../ui.jsx'
import { IcPlus, IcUpload, IcDownload, IcEdit, IcTrash, IcNote } from '../icons.jsx'
import { NOTES } from '../data.js'

export default function Notes() {
  const [tab, setTab] = useState('All')
  const [q, setQ] = useState('')
  const toast = useToast()
  const list = NOTES.filter((n) => (tab === 'All' || n.type === tab) && (n.title + n.batch).toLowerCase().includes(q.toLowerCase()))

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Notes"
        sub="Formula sheets, class notes and question banks. Published notes appear instantly in the student portal for that batch."
      >
        <SearchInput value={q} onChange={setQ} placeholder="Search notes" />
        <button className="btn btn-primary btn-sm" onClick={() => toast('Upload dialog opened')}><IcUpload size={14} /> Upload note</button>
      </PageHead>

      <Tabs items={['All', 'PDF', 'Doc', 'Sheet']} value={tab} onChange={setTab} />

      <div className="dropzone mt">
        <div className="file-badge"><IcNote size={18} /></div>
        <div>
          <div className="lr-t">Drop a PDF or image to add a note</div>
          <div className="lr-s">Files up to 20 MB · batch tagging is required before publishing</div>
        </div>
        <div className="flex-1" />
        <button className="btn btn-soft btn-sm" onClick={() => toast('File picker opened')}>Choose file</button>
      </div>

      <div className="mt grid g3">
        {list.map((n) => (
          <div className="note-card" key={n.id}>
            <div className="row">
              <span className="file-badge">{n.type}</span>
              <div className="flex-1">
                <div className="note-t">{n.title}</div>
                <div className="note-s">{n.batch} · {n.size}</div>
              </div>
              <Badge tone="neutral">{n.id}</Badge>
            </div>
            <div className="spread mt">
              <div className="row">
                <Av initials={n.by.split(' ').map((w) => w[0]).join('')} size="sm" />
                <div>
                  <div className="lr-t">{n.by}</div>
                  <div className="lr-s">{n.date}</div>
                </div>
              </div>
              <div className="row">
                <button className="icon-btn" aria-label="Edit note" onClick={() => toast('Editing ' + n.id)}><IcEdit size={14} /></button>
                <button className="icon-btn" aria-label="Download" onClick={() => toast('Download started')}><IcDownload size={14} /></button>
                <button className="icon-btn" aria-label="Delete note" onClick={() => toast('Note archived')}><IcTrash size={14} /></button>
              </div>
            </div>
          </div>
        ))}
        <button className="note-card note-card add" onClick={() => toast('New note composer opened')} style={{ display: 'grid', placeContent: 'center', minHeight: 132 }}>
          <span className="row" style={{ justifyContent: 'center' }}><IcPlus size={16} /> Add a note</span>
        </button>
      </div>

      <Card className="mt" title="Publishing rules" sub="How notes reach students">
        <div className="perm-grid">
          <div className="role-row">
            <div className="role-t">Batch scoped</div>
            <div className="role-p">A note can only be published to a batch the tutor is assigned to. No global drops.</div>
          </div>
          <div className="role-row">
            <div className="role-t">Versioned</div>
            <div className="role-p">Re-uploading a file keeps the old version visible to students for 7 days.</div>
          </div>
          <div className="role-row">
            <div className="role-t">Downloadable</div>
            <div className="role-p">Students can download but not re-share outside the portal link.</div>
          </div>
        </div>
      </Card>
    </>
  )
}
