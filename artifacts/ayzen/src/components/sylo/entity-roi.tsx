/**
 * components/sylo/entity-roi.tsx — ROI chart + bars for the entity Info page.
 * Headline tiles (ROI, worth, cost, net), value progress + trend (from recorded value history),
 * and worth-vs-cost bars per platform.
 */
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { BarList, Heatmap, ProgressCard, SqTile, TrendChart, carry, roiPoints, useHeatmap, type Point } from "@/components/sylo/trend";

export interface RoiTarget { value: string; label: string; currentValue: number; currentBuyValue: number }

const usd = (v: number) => `${v < 0 ? "-" : ""}$${Math.abs(v).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const Tile = SqTile;

/** part="dashboard": ROI, worth progress, trend and platform bars · part="info": progress heatmap. */
export function EntityRoi({ entityId, targets, part = "dashboard" }: { entityId: number; targets: RoiTarget[]; part?: "dashboard" | "info" }) {
  const heat = useHeatmap(entityId);
  const series = useQuery({ queryKey: ["console-series", "value"], queryFn: () => customFetch<any[]>("/api/console/series?metric=value") });
  const total = targets.find((t) => t.value === "entity");
  const worth = total?.currentValue ?? 0;
  const buy = total?.currentBuyValue ?? 0;
  const net = worth - buy;
  const roi = buy > 0 ? (net / buy) * 100 : null;
  if (part === "info") {
    return (
      <div className="card" style={{ padding: 16 }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 10 }}>Progress heatmap</div>
        <Heatmap days={heat.data ?? []} />
      </div>
    );
  }
  const tone = net >= 0 ? "var(--ok)" : "var(--bad)";

  const mine = (series.data ?? []).filter((r) => r.sourceType === "vault" && Number(r.sourceId) === entityId);
  const totalRows = mine.filter((r) => r.target === "entity");
  const pts: Point[] = carry(totalRows.length ? totalRows : mine);
  const first = pts.length ? pts[0].value : null;

  const bars = targets.filter((t) => t.value !== "entity" && (t.currentValue > 0 || t.currentBuyValue > 0))
    .map((t) => ({ label: t.label, a: t.currentValue, b: t.currentBuyValue }));

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="sx-eb">Overview</div>
      <div className="tgrid" style={{ marginTop: -6 }}>
        <Tile label="ROI" value={roi === null ? "—" : `${roi >= 0 ? "+" : ""}${roi.toFixed(1)}%`} tone={roi === null ? undefined : tone} hint="worth vs buy cost" />
        <Tile label="Worth" value={usd(worth)} />
        <Tile label="Buy cost" value={usd(buy)} />
        <Tile label="Net" value={`${net >= 0 ? "+" : ""}${usd(net)}`} tone={tone} />
      </div>
      <div className="card" style={{ padding: 16 }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 8 }}>ROI over time</div>
        {series.isPending ? <div className="mono" role="status" style={{ padding: 24, textAlign: "center", color: "var(--di)", fontSize: 12 }}>Loading…</div> : <TrendChart points={roiPoints(pts)} kind="pct" height={170} color="var(--ok)" />}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="card" style={{ padding: 16 }}>
          <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 8 }}>Worth over time</div>
          {series.isPending ? <div className="mono" role="status" style={{ padding: 24, textAlign: "center", color: "var(--di)", fontSize: 12 }}>Loading…</div> : <TrendChart points={pts} kind="value" height={190} />}
        </div>
        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          <ProgressCard label="Worth progress" kind="value" first={first} now={pts.length ? worth : null} />
          <div className="card" style={{ padding: 16 }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)", marginBottom: 12 }}>Worth vs cost by platform</div>
            <BarList rows={bars} />
          </div>
        </div>
      </div>
    </div>
  );
}
