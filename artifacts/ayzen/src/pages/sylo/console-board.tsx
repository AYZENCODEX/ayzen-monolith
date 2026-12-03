/**
 * pages/sylo/console-board.tsx — /vault/console/:cat  (cat ∈ entity | local | kyc | game | enrollment)
 *
 * Per-category board: worth, ROI, sold vs still-sellable, profit %, progress and worth progress,
 * with charts. "Sold" = rows whose status is 'sold'; sold revenue is approximated by the account's
 * worth (no sale-price field exists yet for local / KYC), so profit % is worth-vs-buy on sold rows.
 */
import { useMemo } from "react";
import { Link, Redirect, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { BarList, Donut, ProgressCard, TrendChart, carry } from "@/components/sylo/trend";
import { InlineError } from "@/components/console";

export type BoardCat = "entity" | "local" | "kyc" | "game" | "enrollment";
export const BOARD_CATS: { id: BoardCat; label: string; list: string; key: string }[] = [
  { id: "entity", label: "Entity", list: "/api/vault", key: "" },
  { id: "local", label: "Local accounts", list: "/api/local-accounts", key: "accounts" },
  { id: "kyc", label: "KYC", list: "/api/kyc-entries", key: "entries" },
  { id: "game", label: "Game", list: "/api/game-entries", key: "" },
  { id: "enrollment", label: "Enrollment", list: "/api/vault", key: "" },
];

const n = (v: unknown) => { const x = typeof v === "string" ? Number(v) : typeof v === "number" ? v : 0; return Number.isFinite(x) ? x : 0; };
const usd = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const pct = (v: number | null) => (v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);

interface Norm { cat: string; worth: number; buy: number; status: string }

function norm(cat: BoardCat, r: any): Norm {
  const status = String(r.status ?? r.account_status ?? "").toLowerCase();
  if (cat === "local" || cat === "kyc") return { cat: r.category || "Other", worth: n(r.account_worth), buy: n(r.buy_price), status };
  if (cat === "game") return { cat: r.category || r.platform || "Other", worth: n(r.account_worth ?? r.worth), buy: n(r.buy_price ?? r.buy_value), status };
  return { cat: r.projectName || r.project || "Other", worth: n(r.currentValue), buy: n(r.currentBuyValue), status };
}

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)" }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, marginTop: 8, color: tone }}>{value}</div>
      {hint && <div className="mono" style={{ fontSize: 11, color: "var(--mu)", marginTop: 4 }}>{hint}</div>}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 12 }}>{title}</div>
      {children}
    </div>
  );
}

/** Reusable board body — also used as the Console home (cat = all sources). */
export function ConsoleBoard({ cat }: { cat: BoardCat }) {
  const meta = BOARD_CATS.find((c) => c.id === cat)!;
  const rows = useQuery({
    queryKey: ["console-board", cat],
    queryFn: async () => {
      const d = await customFetch<any>(meta.list);
      return (Array.isArray(d) ? d : meta.key ? (d?.[meta.key] ?? []) : []) as any[];
    },
  });
  const series = useQuery({
    queryKey: ["console-series", "value"],
    queryFn: () => customFetch<any[]>("/api/console/series?metric=value"),
  });

  const m = useMemo(() => {
    const list = (rows.data ?? []).map((r) => norm(cat, r));
    const sold = list.filter((r) => r.status === "sold");
    const banned = list.filter((r) => r.status === "banned" || r.status === "suspended");
    const sellable = list.filter((r) => r.status !== "sold" && r.status !== "banned" && r.status !== "suspended");
    const worth = list.reduce((s, r) => s + r.worth, 0);
    const buy = list.reduce((s, r) => s + r.buy, 0);
    const soldWorth = sold.reduce((s, r) => s + r.worth, 0);
    const soldBuy = sold.reduce((s, r) => s + r.buy, 0);
    const groups = new Map<string, { a: number; b: number }>();
    for (const r of list) { const g = groups.get(r.cat) ?? { a: 0, b: 0 }; g.a += r.worth; g.b += r.buy; groups.set(r.cat, g); }
    return {
      total: list.length, sold: sold.length, banned: banned.length, sellable: sellable.length,
      worth, buy, sellableWorth: sellable.reduce((s, r) => s + r.worth, 0),
      roi: buy > 0 ? ((worth - buy) / buy) * 100 : null,
      profit: soldBuy > 0 ? ((soldWorth - soldBuy) / soldBuy) * 100 : null,
      progress: list.length ? (sold.length / list.length) * 100 : 0,
      groups: [...groups.entries()].map(([label, g]) => ({ label, a: g.a, b: g.b })).sort((x, y) => y.a - x.a).slice(0, 8),
    };
  }, [rows.data, cat]);

  const trend = useMemo(() => carry(series.data ?? [], cat === "entity" ? ["vault"] : cat === "local" ? ["local"] : cat === "kyc" ? ["kyc"] : cat === "game" ? ["game"] : []), [series.data, cat]);

  if (rows.error) return <InlineError error={rows.error} onRetry={() => void rows.refetch()} />;
  if (rows.isPending) return <div className="card"><div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div></div>;

  if (cat === "enrollment") {
    return (
      <div className="card"><div className="row" style={{ padding: "22px 18px" }}><div className="g">
        <b style={{ fontWeight: 500 }}>Enrollment overview</b>
        <span className="mono" style={{ fontSize: 12, color: "var(--mu)" }}>Enrollments are projects you farm — open them to see their entities and value.</span>
      </div><Link href="/vault/enrollment/overview" className="btn sm">Open enrollment</Link></div></div>
    );
  }

  const first = trend.length ? trend[0].value : null;
  const now = trend.length ? trend[trend.length - 1].value : null;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Account worth" value={usd(m.worth)} hint={`${m.total} accounts · cost ${usd(m.buy)}`} />
        <Tile label="ROI" value={pct(m.roi)} hint={`${usd(m.worth - m.buy)} net`} tone={m.roi === null ? undefined : m.roi >= 0 ? "var(--ok)" : "var(--bad)"} />
        <Tile label="Sold" value={`${m.sold}`} hint={`${m.sellable} can still be sold`} />
        <Tile label="Profit %" value={pct(m.profit)} hint="on sold accounts" tone={m.profit === null ? undefined : m.profit >= 0 ? "var(--ok)" : "var(--bad)"} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel title="Sell progress">
          <Donut center={`${m.progress.toFixed(0)}%`} parts={[
            { label: "Sold", value: m.sold, color: "var(--ok)" },
            { label: "Can be sold", value: m.sellable, color: "var(--ac)" },
            { label: "Banned", value: m.banned, color: "var(--bad)" },
          ]} />
          <div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 12 }}>Sellable worth: {usd(m.sellableWorth)}</div>
        </Panel>
        <ProgressCard label="Worth progress" kind="value" first={first} now={now ?? (m.total ? m.worth : null)} />
      </div>
      <Panel title="Worth over time"><TrendChart points={trend} kind="value" height={200} /></Panel>
      <Panel title="Worth vs cost by group"><BarList rows={m.groups} /></Panel>
    </div>
  );
}

export default function ConsoleBoardPage() {
  const { cat } = useParams<{ cat: string }>();
  const c = BOARD_CATS.find((x) => x.id === cat);
  if (!c) return <Redirect to="/vault" />;
  return (
    <div className="stack page-enter">
      <Link href="/vault" className="back">‹ Dashboard</Link>
      <div className="ph"><div><div className="eb">Console</div><h1>{c.label}</h1></div></div>
      <ConsoleBoard cat={c.id} />
    </div>
  );
}
