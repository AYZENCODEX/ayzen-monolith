import React from 'react'

/* Grouped revenue bars: collected (forest) vs expected (mint outline) */
export function RevenueChart({ data, height = 210 }) {
  const rows = data.map((d) => ({
    m: d.m,
    collected: d.collected ?? d.revenue ?? 0,
    expected: d.expected ?? d.expense ?? d.cost ?? 0,
  }))
  const max = Math.max(...rows.map((d) => Math.max(d.collected, d.expected)), 1) * 1.08
  const fmt = (n) => Number(n || 0).toLocaleString()
  return (
    <div className="rev-chart" style={{ height }}>
      <div className="rev-grid">
        {[0, 1, 2, 3].map((i) => <span key={i} />)}
      </div>
      <div className="rev-cols">
        {rows.map((d) => (
          <div className="rev-col" key={d.m}>
            <div className="rev-bars">
              <span
                className="rev-bar exp"
                style={{ height: `${(d.expected / max) * 100}%` }}
                title={`Cost BDT ${fmt(d.expected)}`}
              />
              <span
                className="rev-bar col"
                style={{ height: `${(d.collected / max) * 100}%` }}
                title={`Collected BDT ${fmt(d.collected)}`}
              />
            </div>
            <div className="rev-x">{d.m}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* Smooth single-series line with area fill */
export function LineChart({ points, height = 120, stroke = 'var(--forest)' }) {
  const w = 300
  const h = height
  const max = Math.max(...points) * 1.1
  const min = Math.min(...points) * 0.85
  const xy = points.map((p, i) => [
    (i / (points.length - 1)) * w,
    h - ((p - min) / (max - min || 1)) * (h - 12) - 6,
  ])
  const d = xy
    .map(([x, y], i) => {
      if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`
      const [px, py] = xy[i - 1]
      const cx = (px + x) / 2
      return `C${cx.toFixed(1)},${py.toFixed(1)} ${cx.toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  const area = `${d} L${w},${h} L0,${h} Z`
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#lg)" />
      <path d={d} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 3.4 : 2.2} fill="var(--white)" stroke={stroke} strokeWidth="2" />
      ))}
    </svg>
  )
}

/* Donut with legend */
const TONE_COLOR = {
  green: 'var(--emerald)',
  emerald: 'var(--emerald)',
  forest: 'var(--forest)',
  mint: 'var(--mint)',
  sand: 'var(--sand)',
  ink: 'var(--ink)',
  red: 'var(--danger)',
  warn: 'var(--warn)',
  neutral: 'var(--ink-25)',
}

export function Donut({ data, size = 168, thickness = 20, centerLabel, centerValue }) {
  const rows = (data || []).map((d, idx) => ({
    k: d.k ?? d.label ?? ('Slice ' + (idx + 1)),
    v: Number(d.v ?? d.value ?? 0),
    c: d.c ?? TONE_COLOR[d.tone] ?? 'var(--emerald)',
  }))
  const total = rows.reduce((s, d) => s + d.v, 0) || 1
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="donut-wrap">
      <div className="donut" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-soft)" strokeWidth={thickness} />
          {rows.map((d, idx) => {
            const len = (d.v / total) * c
            const el = (
              <circle
                key={d.k + '-' + idx}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={d.c}
                strokeWidth={thickness}
                strokeDasharray={`${Math.max(len - 3, 0)} ${Math.max(c - len + 3, 0)}`}
                strokeDashoffset={-offset}
                strokeLinecap="round"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            )
            offset += len
            return el
          })}
        </svg>
        <div className="donut-center">
          <b className="num">{centerValue}</b>
          <span>{centerLabel}</span>
        </div>
      </div>
      <ul className="legend">
        {rows.map((d, idx) => (
          <li key={d.k + '-lg-' + idx}>
            <i style={{ background: d.c }} />
            <span>{d.k}</span>
            <b className="num">{Math.round((d.v / total) * 100)}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* Attendance heatmap: rows = weeks, cols = class days */
export function Heatmap({ data, days }) {
  const tone = (v) => (v === 0 ? 'z' : v >= 4 ? 'a4' : v === 3 ? 'a3' : 'a2')
  return (
    <div className="heat">
      <div className="heat-head">
        <span />
        {days.map((d) => <span key={d}>{d}</span>)}
      </div>
      {data.map((row, r) => (
        <div className="heat-row" key={r}>
          <span className="heat-w">W{r + 1}</span>
          {row.map((v, i) => (
            <span className="heat-c" key={i} data-v={tone(v)} title={`${days[i]} · week ${r + 1} · ${v === 0 ? 'no class' : `${v * 25}% turnup`}`} />
          ))}
        </div>
      ))}
      <div className="heat-key">
        <span>No class</span>
        <i data-v="z" /><i data-v="a2" /><i data-v="a3" /><i data-v="a4" />
        <span>100%</span>
      </div>
    </div>
  )
}

/* Horizontal comparison bars */
export function TrackList({ rows }) {
  const max = Math.max(...rows.map((r) => r.value))
  return (
    <div className="tracks">
      {rows.map((r) => (
        <div className="track" key={r.label}>
          <div className="track-top">
            <span>{r.label}</span>
            <b className="num">{r.display || r.value}</b>
          </div>
          <div className="pbar" data-t={r.tone}>
            <i style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

/* Sparkline block used in small stat cards */
export function Spark({ points, tone = 'forest' }) {
  const cols = { forest: 'var(--forest)', emerald: 'var(--emerald)', sand: 'var(--sand)' }
  return <LineChart points={points} height={46} stroke={cols[tone]} />
}
