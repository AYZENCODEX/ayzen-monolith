import React, { useState } from 'react'
import { PageHead, Card, Badge, StatusPill, Progress, Tabs, useToast } from '../ui.jsx'
import { TrackList, LineChart } from '../charts.jsx'
import { IcPlus, IcDownload, IcTarget, IcTrend } from '../icons.jsx'
import { TESTS, STUDENTS } from '../data.js'

export default function TestProgress() {
  const [tab, setTab] = useState('All batches')
  const toast = useToast()
  const best = TESTS.reduce((a, b) => (b.avg / b.marks > a.avg / a.marks ? b : a), TESTS[0])

  return (
    <>
      <PageHead
        eyebrow="Academics"
        title="Test progress"
        sub="Marks per test, per batch. Weak chapters surface automatically so the next class can target them."
      >
        <Tabs items={['All batches', 'Physics', 'Higher Math']} value={tab} onChange={setTab} />
        <button className="btn btn-outline btn-sm" onClick={() => toast('Marks sheet exported')}><IcDownload size={14} /> Export</button>
        <button className="btn btn-primary btn-sm" onClick={() => toast('New test created')}><IcPlus size={14} /> New test</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat"><div className="st-label"><IcTarget size={14} /><span>Tests this term</span></div><div className="st-val num">4</div><div className="st-foot"><span>1 published today</span></div></div>
        <div className="stat"><div className="st-label"><IcTrend size={14} /><span>Batch average</span></div><div className="st-val num">71<small>%</small></div><div className="st-foot"><span className="trend" data-up="true">▲ 4.1%</span><span>vs test 02</span></div></div>
        <div className="stat"><div className="st-label"><span>Highest</span></div><div className="st-val num">29<small>/30</small></div><div className="st-foot"><span>{best.title}</span></div></div>
        <div className="stat" data-accent="true"><div className="st-label"><span>Below 40%</span></div><div className="st-val num">3</div><div className="st-foot"><span>Students flagged for support</span></div></div>
      </div>

      <div className="grid split-2 mt">
        <Card title="Average marks by test" sub="Scale of each paper is normalised to 100%">
          <div className="test-bars">
            {TESTS.map((t) => (
              <div className="tb-row" key={t.id}>
                <div className="flex-1">
                  <div className="row"><span className="lr-t">{t.title}</span><div className="flex-1" /><span className="num small">{Math.round((t.avg / t.marks) * 100)}%</span></div>
                  <div className="pbar mt-s" data-t={t.avg / t.marks > 0.7 ? 'green' : 'sand'}>
                    <i style={{ width: `${(t.avg / t.marks) * 100}%` }} />
                  </div>
                  <div className="lr-s mt-s">{t.date} · {t.appeared}/{t.total} appeared · avg {t.avg}/{t.marks}</div>
                </div>
                <StatusPill status={t.status} />
              </div>
            ))}
          </div>
        </Card>

        <div className="stack">
          <Card title="Chapter weakness" sub="Average score by chapter across the batch">
            <TrackList
              rows={[
                { label: 'Work, Energy & Power', value: 48, display: '48%', tone: 'red' },
                { label: 'Circular Motion', value: 61, display: '61%', tone: 'sand' },
                { label: 'Dynamics', value: 74, display: '74%', tone: 'green' },
                { label: 'Physical World', value: 88, display: '88%', tone: 'green' },
              ]}
            />
          </Card>
          <Card title="Score distribution" sub="Dynamics — Weekly Test 03">
            <div className="row-wrap">
              <span className="chip">0–10 · 1</span>
              <span className="chip">11–20 · 6</span>
              <span className="chip">21–25 · 9</span>
              <span className="chip on">26–30 · 6</span>
            </div>
            <div className="range-legend mt">
              <span>Low 11</span><span>Median 22</span><span>High 29</span>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt" title="Marks table" sub="Dynamics — Weekly Test 03 · out of 30" bodyPad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Student</th><th>Roll</th><th>Marks</th><th>Grade</th><th>Change</th><th>Remark</th></tr></thead>
            <tbody>
              {STUDENTS.slice(0, 8).map((s, i) => {
                const mk = [27, 24, 19, 29, 22, 15, 26, 21][i]
                return (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td className="num">{s.roll}</td>
                    <td><span className="marks-pill">{mk}</span></td>
                    <td><Badge tone={mk >= 24 ? 'green' : mk >= 18 ? 'sand' : 'red'}>{mk >= 24 ? 'A' : mk >= 18 ? 'B' : 'C'}</Badge></td>
                    <td><span className="trend" data-up={i % 3 !== 0 ? 'true' : 'false'}>{i % 3 !== 0 ? '▲' : '▼'} {1 + (i % 3)}</span></td>
                    <td className="small muted">{mk >= 24 ? 'Strong on energy theorem' : mk >= 18 ? 'Needs practice on power' : 'Book a support class'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
