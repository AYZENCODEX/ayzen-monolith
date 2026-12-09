import React, { useState } from 'react'
import { PageHead, Card, Badge, Progress, useToast, Tabs } from '../ui.jsx'
import { RevenueChart, Donut, TrackList } from '../charts.jsx'
import { IcDownload, IcTrend, IcCash, IcUsers } from '../icons.jsx'

const MONTHS = [
  { m: 'Jul', revenue: 41200, expense: 21400 },
  { m: 'Aug', revenue: 46800, expense: 22100 },
  { m: 'Sep', revenue: 50100, expense: 24900 },
  { m: 'Oct', revenue: 52400, expense: 23600 },
  { m: 'Nov', revenue: 55100, expense: 25100 },
  { m: 'Dec', revenue: 58400, expense: 26800 },
]
const SPLIT = [
  { label: 'Tuition fees', value: 46200, tone: 'green' },
  { label: 'Admission fees', value: 7400, tone: 'forest' },
  { label: 'Test & materials', value: 4800, tone: 'sand' },
]
const BY_BATCH = [
  { label: 'HSC 2026 Physics — Morning', value: 86, display: 'BDT 21,400', tone: 'green' },
  { label: 'SSC 2027 Higher Math', value: 72, display: 'BDT 17,800', tone: 'green' },
  { label: 'Admission Chemistry — Evening', value: 58, display: 'BDT 12,600', tone: 'sand' },
  { label: 'HSC 2026 English — Draft', value: 24, display: 'BDT 6,600', tone: 'red' },
]

export default function Revenue() {
  const [range, setRange] = useState('6 months')
  const toast = useToast()
  const net = MONTHS[MONTHS.length - 1].revenue - MONTHS[MONTHS.length - 1].expense

  return (
    <>
      <PageHead
        eyebrow="Finance"
        title="Revenue"
        sub="Collected revenue against operating cost. Nothing here is projected, only money that actually landed."
      >
        <Tabs items={['6 months', '12 months', 'Term']} value={range} onChange={setRange} />
        <button className="btn btn-outline btn-sm" onClick={() => toast('Revenue report exported')}><IcDownload size={14} /> Export report</button>
      </PageHead>

      <div className="grid g4">
        <div className="stat" data-accent="true"><div className="st-label"><IcCash size={14} /><span>December revenue</span></div><div className="st-val num">58,400</div><div className="st-foot"><span className="trend" data-up="true">▲ 6%</span><span>vs November</span></div></div>
        <div className="stat"><div className="st-label"><span>Operating cost</span></div><div className="st-val num">26,800</div><div className="st-foot"><span>Rent, salaries, materials</span></div></div>
        <div className="stat"><div className="st-label"><IcTrend size={14} /><span>Net margin</span></div><div className="st-val num">{Math.round((net / 58400) * 100)}<small>%</small></div><div className="st-foot"><span className="trend" data-up="true">▲ 2.1%</span><span>margin</span></div></div>
        <div className="stat"><div className="st-label"><IcUsers size={14} /><span>Revenue per student</span></div><div className="st-val num">1,825</div><div className="st-foot"><span>32 active students</span></div></div>
      </div>

      <Card className="mt" title="Revenue vs cost" sub={`${range} · BDT, collected only`}>
        <RevenueChart data={MONTHS} />
      </Card>

      <div className="grid split-2 mt">
        <Card title="Revenue mix" sub="December 2026">
          <Donut data={SPLIT.map((s) => ({ label: s.label, value: s.value, tone: s.tone }))} centerValue="58.4k" centerLabel="Total" />
        </Card>
        <Card title="Top batches by revenue" sub="Share of December collection">
          <TrackList rows={BY_BATCH} />
          <div className="divider" />
          <div className="row">
            <span className="small muted">Draft batches cannot collect fees until published</span>
            <div className="flex-1" />
            <button className="btn btn-ghost btn-sm" onClick={() => toast('Batch revenue breakdown opened')}>Breakdown</button>
          </div>
        </Card>
      </div>

      <Card className="mt" title="Monthly ledger" sub="Collected, spent, net" bodyPad={false}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Month</th><th className="t-right">Revenue</th><th className="t-right">Cost</th><th className="t-right">Net</th><th>Margin</th><th>Trend</th></tr></thead>
            <tbody>
              {MONTHS.map((r, i) => {
                const n = r.revenue - r.expense
                const prev = i ? MONTHS[i - 1].revenue : r.revenue
                const up = r.revenue >= prev
                return (
                  <tr key={r.m}>
                    <td><b>{r.m} 2026</b></td>
                    <td className="t-right num">{r.revenue.toLocaleString()}</td>
                    <td className="t-right num">{r.expense.toLocaleString()}</td>
                    <td className="t-right num"><b>{n.toLocaleString()}</b></td>
                    <td style={{ width: 140 }}><Progress value={Math.round((n / r.revenue) * 100)} height={6} /></td>
                    <td><span className="trend" data-up={up ? 'true' : 'false'}>{up ? '▲' : '▼'} {Math.abs(Math.round(((r.revenue - prev) / prev) * 100))}%</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span className="small muted">Fees are recognised on the date collected, not the invoice date.</span>
          <div className="flex-1" />
          <Badge tone="green" dot>Reconciled 09 Dec 2026</Badge>
        </div>
      </Card>
    </>
  )
}
