/**
 * components/sylo/trend.tsx — small visual building blocks for the Sylo dashboards:
 *   TrendChart    area chart of a value / follower series
 *   ProgressCard  "first recorded → now" with delta, % and a bar
 *   BarList       horizontal bars (worth vs cost per group)
 *   Donut         share ring (sold / sellable / banned)
 *   AccountTrend  per-account value or follower chart + progress, read from value history
 *   carry         merge per-source monthly series into one carried-forward total
 */
import { CountValue } from "@/components/sylo/motion";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, Pie, PieChart } from "recharts";
import { customFetch } from "@workspace/api-client-react";

export interface Point { t: string; value: number; buy?: number }

const fmtUsd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtNum = (n: number) => Math.round(n).toLocaleString();
export const fmtBy = (kind: "value" | "follower" | "pct") => (kind === "follower" ? fmtNum : kind === "pct" ? (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%` : fmtUsd);

export function TrendChart({ points, kind, height = 180, color = "var(--ac)" }: { points: Point[]; kind: "value" | "follower" | "pct"; height?: number; color?: string }) {
  const f = fmtBy(kind);
  if (points.length === 0) {
    return <div className="mono" style={{ padding: "34px 12px", textAlign: "center", color: "var(--di)", fontSize: 12 }}>No {kind === "follower" ? "follower" : "value"} records yet — add one to start the chart.</div>;
  }
  if (points.length === 1) points = [{ ...points[0], t: "start" }, points[0]];
  const id = `g-${kind}-${color.replace(/\W/g, "")}`;
  return (
    <div style={{ width: "100%", height }} role="img" aria-label={`${kind} trend chart`}>
      <ResponsiveContainer>
        <AreaChart data={points} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
          <XAxis dataKey="t" tick={{ fill: "#8d9288", fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tick={{ fill: "#8d9288", fontSize: 10 }} tickLine={false} axisLine={false} width={46} tickFormatter={(v) => (kind === "follower" ? fmtNum(v) : kind === "pct" ? `${Math.round(v)}%` : `$${fmtNum(v)}`)} />
          <Tooltip formatter={(v: number) => [f(v), kind === "follower" ? "Followers" : kind === "pct" ? "ROI" : "Value"]} contentStyle={{ background: "#14170f", border: "1px solid rgba(255,255,255,.12)", borderRadius: 8, fontSize: 12 }} labelStyle={{ color: "#a1a597" }} />
          <Area type="monotone" dataKey="value" stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} activeDot={{ r: 4 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProgressCard({ label, kind, first, now }: { label: string; kind: "value" | "follower" | "pct"; first: number | null; now: number | null }) {
  const f = fmtBy(kind);
  const has = first !== null && now !== null;
  const delta = has ? now! - first! : 0;
  const pct = has && first! > 0 ? (delta / first!) * 100 : null;
  const up = delta >= 0;
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)" }}>{label}</div>
      {has ? (
        <>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
            <b style={{ fontSize: 24, fontWeight: 600 }}>{f(now!)}</b>
            <span className="mono" style={{ fontSize: 12, color: up ? "var(--ok)" : "var(--bad)" }}>
              {up ? "▲" : "▼"} {f(Math.abs(delta))}{pct !== null ? ` · ${up ? "+" : ""}${pct.toFixed(1)}%` : ""}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 11, color: "var(--mu)", marginTop: 4 }}>from {f(first!)} first recorded</div>
          <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,.07)", marginTop: 12, overflow: "hidden" }}>
            <div className="sx-fill" style={{ width: `${Math.min(100, Math.max(4, pct === null ? (up ? 100 : 4) : (up ? Math.min(100, 50 + pct / 2) : Math.max(4, 50 + pct / 2))))}%`, height: "100%", background: up ? "var(--ok)" : "var(--bad)" }} />
          </div>
        </>
      ) : (
        <div className="mono" style={{ fontSize: 12, color: "var(--di)", marginTop: 10 }}>No records yet</div>
      )}
    </div>
  );
}

export function BarList({ rows, money = true }: { rows: { label: string; a: number; b?: number }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b ?? 0]));
  const f = money ? fmtUsd : fmtNum;
  if (rows.length === 0) return <div className="mono" style={{ padding: "22px 12px", textAlign: "center", color: "var(--di)", fontSize: 12 }}>Nothing to chart yet</div>;
  return (
    <div style={{ display: "grid", gap: 12 }}>
      {rows.map((r) => (
        <div key={r.label}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, marginBottom: 5 }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
            <span className="mono" style={{ color: "var(--mu)" }}>{f(r.a)}{r.b !== undefined ? ` / ${f(r.b)}` : ""}</span>
          </div>
          <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,.07)", overflow: "hidden" }}>
            <div style={{ width: `${(r.a / max) * 100}%`, height: "100%", background: "var(--ac)" }} />
          </div>
          {r.b !== undefined && (
            <div style={{ height: 4, borderRadius: 999, background: "rgba(255,255,255,.05)", overflow: "hidden", marginTop: 3 }}>
              <div style={{ width: `${(r.b / max) * 100}%`, height: "100%", background: "var(--copper)" }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Donut({ parts, center }: { parts: { label: string; value: number; color: string }[]; center?: string }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  const data = total === 0 ? [{ label: "none", value: 1, color: "rgba(255,255,255,.08)" }] : parts.filter((p) => p.value > 0);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap" }}>
      <div style={{ width: 130, height: 130, position: "relative" }} role="img" aria-label="share chart">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="label" innerRadius={42} outerRadius={62} stroke="none" paddingAngle={data.length > 1 ? 2 : 0}>
              {data.map((p) => <Cell key={p.label} fill={p.color} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="mono" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontSize: 18, fontWeight: 600 }}>{center ?? total}</div>
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        {parts.map((p) => (
          <div key={p.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
            <i style={{ width: 9, height: 9, borderRadius: 3, background: p.color, display: "inline-block" }} />
            <span style={{ color: "var(--mu)" }}>{p.label}</span><b className="mono">{p.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── per-account trend (value / followers) from the account's own history ───────── */

interface HistRow { value: number | string; created_at?: string; createdAt?: string; buy_value?: number | string }
const day = (s: string) => new Date(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function useAccountSeries(sourceType: "local" | "vault", id: number, kind: "value" | "follower") {
  const base = sourceType === "local" ? "/api/local-accounts" : "/api/vault";
  return useQuery({
    queryKey: ["trend", sourceType, id, kind],
    queryFn: async (): Promise<Point[]> => {
      const rows = await customFetch<HistRow[]>(`${base}/${id}/value-history${kind === "follower" ? "?metric=follower" : ""}`);
      return (Array.isArray(rows) ? rows : [])
        .map((r) => ({ at: r.created_at ?? r.createdAt ?? "", value: Number(r.value) || 0, buy: Number(r.buy_value) || 0 }))
        .filter((r) => r.at)
        .sort((a, b) => +new Date(a.at) - +new Date(b.at))
        .map((r) => ({ t: day(r.at), value: r.value, buy: r.buy }));
    },
  });
}

export function AccountTrend({ sourceType, id, kind, title, color, nowOverride }: { sourceType: "local" | "vault"; id: number; kind: "value" | "follower"; title: string; color?: string; nowOverride?: number | null }) {
  const q = useAccountSeries(sourceType, id, kind);
  const pts = q.data ?? [];
  const first = pts.length ? pts[0].value : null;
  const now = nowOverride ?? (pts.length ? pts[pts.length - 1].value : null);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <ProgressCard label={`${title} progress`} kind={kind} first={first} now={now} />
      <div className="card" style={{ padding: 16 }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 8 }}>{title} chart</div>
        {q.isPending ? <div className="mono" style={{ padding: 24, textAlign: "center", color: "var(--di)", fontSize: 12 }} role="status">Loading…</div> : <TrendChart points={pts} kind={kind} color={color} />}
      </div>
    </div>
  );
}

/**
 * Merge per-source monthly rows into one total series. A source with no row in a month keeps its
 * last known value (carried forward), so adding a record to one account never makes the total dip.
 */
export function carry(rows: { sourceType: string; sourceId: number; target: string; month: string; value: number; buyValue: number }[], only?: string[]): Point[] {
  const keep = only ? rows.filter((r) => only.includes(r.sourceType)) : rows;
  const months = [...new Set(keep.map((r) => r.month))].sort();
  const last = new Map<string, { value: number; buy: number }>();
  const by = new Map<string, typeof keep>();
  for (const r of keep) { const a = by.get(r.month) ?? []; a.push(r); by.set(r.month, a); }
  return months.map((m) => {
    for (const r of by.get(m) ?? []) last.set(`${r.sourceType}:${r.sourceId}:${r.target}`, { value: r.value, buy: r.buyValue });
    let value = 0, buy = 0;
    for (const v of last.values()) { value += v.value; buy += v.buy; }
    return { t: m, value, buy };
  });
}

/** Square stat tile (aspect 1:1, centred) — the standard Sylo dashboard / console card. */
export function SqTile({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string }) {
  return (
    <div className="card sqt">
      <div className="mono sqt-l">{label}</div>
      <div className="sqt-b">
        <div className="sqt-v" style={{ color: tone }}><CountValue value={value} /></div>
        {hint && <div className="mono sqt-h">{hint}</div>}
      </div>
    </div>
  );
}

/** "2y 3m" style age from a date. */
export function ageOf(d: string | null | undefined): string | null {
  if (!d) return null;
  const t = new Date(d); if (Number.isNaN(+t)) return null;
  const days = Math.floor((Date.now() - +t) / 86400000);
  if (days < 0) return null;
  if (days < 31) return `${days}d`;
  const m = Math.floor(days / 30.44);
  return m < 12 ? `${m}m` : `${Math.floor(m / 12)}y${m % 12 ? ` ${m % 12}m` : ""}`;
}

/** GitHub-style activity heatmap: last `weeks` weeks, one cell per day, intensity = count. */
export function Heatmap({ days, weeks = 26 }: { days: { day: string; count: number }[]; weeks?: number }) {
  const map = new Map(days.map((d) => [d.day, d.count]));
  const end = new Date(); end.setHours(0, 0, 0, 0);
  const start = new Date(end); start.setDate(start.getDate() - (weeks * 7 - 1) - start.getDay());
  const cols: { key: string; c: number; future: boolean }[][] = [];
  const cur = new Date(start);
  let max = 1;
  for (const v of map.values()) max = Math.max(max, v);
  while (cur <= end) {
    const col: { key: string; c: number; future: boolean }[] = [];
    for (let i = 0; i < 7; i++) {
      const key = cur.toISOString().slice(0, 10);
      col.push({ key, c: map.get(key) ?? 0, future: cur > end });
      cur.setDate(cur.getDate() + 1);
    }
    cols.push(col);
  }
  const total = days.reduce((n, d) => n + d.count, 0);
  const shade = (c: number) => (c === 0 ? "rgba(255,255,255,.06)" : `color-mix(in srgb, var(--ac) ${Math.round(25 + (c / max) * 75)}%, transparent)`);
  return (
    <div>
      <div style={{ overflowX: "auto", paddingBottom: 4 }} role="img" aria-label={`Activity heatmap, ${total} updates`}>
        <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: 13, gap: 3, width: "max-content" }}>
          {cols.map((col, i) => (
            <div key={i} style={{ display: "grid", gridTemplateRows: "repeat(7, 13px)", gap: 3 }}>
              {col.map((d) => <i key={d.key} title={d.future ? "" : `${d.key}: ${d.c} update${d.c === 1 ? "" : "s"}`} style={{ width: 13, height: 13, borderRadius: 3, background: d.future ? "transparent" : shade(d.c) }} />)}
            </div>
          ))}
        </div>
      </div>
      <div className="mono" style={{ fontSize: 11, color: "var(--mu)", marginTop: 8 }}>{total} value / follower updates in the last {weeks} weeks · darker = more</div>
    </div>
  );
}

/** Daily update counts for the heatmap. `entityId` limits it to one vault entity. */
export function useHeatmap(entityId?: number) {
  return useQuery({
    queryKey: ["console-heatmap", entityId ?? "all"],
    queryFn: () => customFetch<{ day: string; count: number }[]>(`/api/console/heatmap${entityId ? `?entityId=${entityId}` : ""}`),
  });
}

/** Worth-vs-buy series → ROI % per month (points without a buy value are skipped). */
export function roiPoints(pts: Point[]): Point[] {
  return pts.filter((p) => (p.buy ?? 0) > 0).map((p) => ({ t: p.t, value: ((p.value - (p.buy ?? 0)) / (p.buy ?? 1)) * 100 }));
}
