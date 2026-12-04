/** pages/sylo/entry-dashboards.tsx — Dashboard tab bodies for KYC and Game accounts. */
import { BarList, Donut, SqTile, ageOf } from "@/components/sylo/trend";
import type { KycEntry } from "@/components/kyc-entries";
import type { GameEntry } from "@/components/game-entries";
import { GAME_INFO, parseGameInfo } from "@/config/game-info";
import { day } from "./entry-detail";

const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const Panel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="card" style={{ padding: 16 }}>
    <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 12 }}>{title}</div>
    {children}
  </div>
);

export function KycDashboard({ k }: { k: KycEntry }) {
  const buy = Number(k.account_buy_price ?? k.buy_price) || 0;
  const worth = Number(k.account_worth) || 0;
  let bals: { asset: string; amount?: string; usd?: string }[] = [];
  try { const b = JSON.parse((k as any).balances ?? "[]"); if (Array.isArray(b)) bals = b.filter((x) => x?.asset); } catch { /* ignore */ }
  const balTotal = bals.reduce((n, b) => n + (Number(b.usd) || 0), 0);
  const pnl = buy > 0 ? worth - buy : null;
  const rows = bals.map((b) => ({ label: `${b.asset}${b.amount ? ` · ${b.amount}` : ""}`, a: Number(b.usd) || 0 })).sort((x, y) => y.a - x.a);
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SqTile label="Country" value={k.location || "—"} hint="account country" />
        <SqTile label="Exchange" value={k.platform || k.category || "—"} hint={k.category} />
        <SqTile label="Balance" value={usd(balTotal)} hint={`${bals.length} asset${bals.length === 1 ? "" : "s"}`} tone="var(--ok)" />
        <SqTile label="Age" value={ageOf(k.account_create_date as any) ?? "—"} hint={day(k.account_create_date as any) ? `since ${day(k.account_create_date as any)}` : undefined} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Panel title="Balance by asset">{rows.length ? <BarList rows={rows} /> : <span className="mono" style={{ color: "var(--di)", fontSize: 12 }}>No balances added yet.</span>}</Panel>
        <Panel title="Worth vs cost">
          <Donut center={pnl === null ? usd(worth) : `${pnl >= 0 ? "+" : ""}${((pnl / buy) * 100).toFixed(0)}%`} parts={[
            { label: "Worth", value: Math.round(worth), color: "var(--ok)" },
            { label: "Cost", value: Math.round(buy), color: "var(--copper)" },
          ]} />
          <div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 12 }}>{pnl === null ? "Add a buy price to see profit." : `Net ${pnl >= 0 ? "profit" : "loss"} ${usd(pnl)}`}</div>
        </Panel>
      </div>
    </div>
  );
}

export function GameDashboard({ e }: { e: GameEntry }) {
  const gi = parseGameInfo(e.game_info);
  const inv = Number(gi.inventoryValue) || 0;
  const tags = Array.isArray(e.tags) ? e.tags : [];
  const cells: [string, string | null | undefined][] = [
    ["Rank", e.rank], ["Level", e.level], ["Account age", e.account_age], ["Server / region", gi.region],
    ["Hours played", gi.hours], ["Inventory value", inv ? usd(inv) : null],
  ];
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {cells.map(([l, v]) => <SqTile key={l} label={l} value={v || "—"} tone={l === "Inventory value" && v ? "var(--ok)" : undefined} />)}
      </div>
      <Panel title="What this account has">
        <div style={{ display: "grid", gap: 12 }}>
          {GAME_INFO.filter((g) => ["weapons", "skins", "characters", "items"].includes(g.key)).map((g) => (
            <div key={g.key}>
              <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 6 }}>{g.label}</div>
              {gi[g.key] ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {gi[g.key].split(/[,\n]+/).map((x) => x.trim()).filter(Boolean).map((x, i) => <span key={i} className="chip">{x}</span>)}
                </div>
              ) : <span className="mono" style={{ color: "var(--di)", fontSize: 12 }}>Nothing added</span>}
            </div>
          ))}
          {tags.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{tags.map((t) => <span key={t} className="chip">#{t}</span>)}</div>}
        </div>
      </Panel>
    </div>
  );
}
