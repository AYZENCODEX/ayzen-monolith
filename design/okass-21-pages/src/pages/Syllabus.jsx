import React, { useState } from 'react'
import { PageHead, Card, Badge, Progress, useToast, Tabs } from '../ui.jsx'
import { IcCheck, IcEdit, IcPlus, IcBook } from '../icons.jsx'
import { SYLLABUS, BATCHES } from '../data.js'

export default function Syllabus() {
  const [batch, setBatch] = useState(BATCHES[0].name)
  const [open, setOpen] = useState(SYLLABUS[0].id)
  const toast = useToast()
  const done = SYLLABUS.filter((c) => c.status === 'Completed').length

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Syllabus"
        sub="Chapter-by-chapter coverage for the batch. Students see the same tracker in their portal, so nobody guesses where the class is."
      >
        <Tabs items={BATCHES.map((b) => b.exam).slice(0, 3)} value={batch} onChange={setBatch} />
        <button className="btn btn-primary btn-sm" onClick={() => toast('Chapter added to syllabus')}><IcPlus size={14} /> Add chapter</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat"><div className="st-label"><IcBook size={14} /><span>Chapters</span></div><div className="st-val num">{SYLLABUS.length}</div><div className="st-foot"><span>HSC 2026 Physics</span></div></div>
        <div className="stat"><div className="st-label"><IcCheck size={14} /><span>Completed</span></div><div className="st-val num">{done}</div><div className="st-foot"><span>of {SYLLABUS.length} chapters</span></div></div>
        <div className="stat"><div className="st-label"><span>Classes scheduled</span></div><div className="st-val num">{SYLLABUS.reduce((s, c) => s + c.classes, 0)}</div><div className="st-foot"><span>Term 2 of 3</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Overall coverage</span></div><div className="st-val num">62<small>%</small></div><div className="st-foot"><span className="trend" data-up="true">▲ 8%</span><span>this month</span></div></div>
      </div>

      <Card className="mt" title="Coverage by chapter" sub={`${batch} · updated 07 Dec 2026`} bodyPad={false}>
        <div style={{ padding: '6px 0' }}>
          {SYLLABUS.map((c, i) => (
            <div key={c.id}>
              <button
                className="syl-item"
                onClick={() => setOpen(open === c.id ? null : c.id)}
                style={{ width: '100%', textAlign: 'left' }}
              >
                <span className="syl-num">{i + 1}</span>
                <span className="flex-1">
                  <span className="syl-title">{c.chapter}</span>
                  <span className="syl-topic">{c.topic}</span>
                </span>
                <span style={{ width: 150 }}>
                  <Progress value={c.progress} height={7} tone={c.status === 'Completed' ? 'green' : 'sand'} />
                </span>
                <span className="num small">{c.done}/{c.classes}</span>
                <Badge tone={c.status === 'Completed' ? 'green' : 'sand'} dot>{c.status}</Badge>
              </button>
              {open === c.id && (
                <div className="syl-body">
                  {c.items.map((it) => (
                    <div className="syl-item" key={it.t}>
                      <span className="syl-num" data-done={it.d}>{it.d ? '✓' : '·'}</span>
                      <span className="flex-1 small">{it.t}</span>
                      {it.d ? <Badge tone="green">Taught</Badge> : <Badge tone="neutral">Pending</Badge>}
                    </div>
                  ))}
                  <div className="row mt-s">
                    <span className="small muted">{c.tests} test{c.tests > 1 ? 's' : ''} planned for this chapter</span>
                    <div className="flex-1" />
                    <button className="btn btn-ghost btn-sm" onClick={() => toast('Chapter progress updated')}><IcEdit size={13} /> Mark progress</button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="card-foot">
          <span className="small muted">Marking a chapter complete unlocks the matching test in the student portal.</span>
          <div className="flex-1" />
          <button className="btn btn-soft btn-sm" onClick={() => toast('Syllabus published to batch')}>Publish to students</button>
        </div>
      </Card>
    </>
  )
}
