/**
 * components/sylo/health-tiles.tsx — account health as tiles (score card + one tile per check).
 * Same checks/score as HealthChecklistCard, laid out with Sylo's .tgrid so it stays 2-up on phones.
 */
import { Check, X, AlertTriangle } from "lucide-react";
import { healthScoreFor, healthLabel } from "@/components/vault/health-checklist";
import { CountValue } from "@/components/sylo/motion";
import type { CheckItem } from "@/config/columns/entity-view";

export function HealthTiles({ title = "Health", checks, entry }: { title?: string; checks: CheckItem[]; entry: any }) {
  const score = healthScoreFor(checks, entry);
  const { label } = healthLabel(score);
  const tone = score >= 80 ? "var(--ok)" : score >= 50 ? "var(--warn, #f5b94a)" : "var(--bad)";
  const missing = checks.filter((c) => !c.getValue(entry));
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div className="card" style={{ padding: 0 }}>
        <div className="sx-hscore">
          <div>
            <div className="mono" style={{ fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--di)" }}>{title}</div>
            <div style={{ fontSize: 28, fontWeight: 600, color: tone, marginTop: 2 }}><CountValue value={`${score}%`} /></div>
          </div>
          <span className="pill" style={{ color: tone, borderColor: tone }}>{label}</span>
        </div>
        <div className="sx-hbar" role="progressbar" aria-valuenow={score} aria-valuemin={0} aria-valuemax={100} aria-label={title}>
          <i style={{ width: `${score}%`, background: tone }} />
        </div>
      </div>
      <div className="tgrid">
        {checks.map((c) => {
          const has = !!c.getValue(entry);
          const Icon = c.icon;
          return (
            <div key={c.key} className={`card sqt sx-chk ${has ? "ok" : "no"}`}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                <Icon size={15} aria-hidden="true" style={{ flex: "0 0 auto", opacity: has ? 1 : .55 }} />
                <span className="mono sqt-l" style={{ whiteSpace: "normal" }}>{c.label}</span>
              </div>
              <span className="sx-st" aria-label={has ? "Set" : "Missing"}>{has ? <Check size={13} /> : <X size={13} />}</span>
            </div>
          );
        })}
      </div>
      {missing.length > 0 && (
        <div className="sx-miss">
          <div className="mono" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, letterSpacing: ".12em", textTransform: "uppercase", color: "var(--warn, #f5b94a)" }}>
            <AlertTriangle size={13} aria-hidden="true" /> Missing ({missing.length})
          </div>
          <p className="mono" style={{ margin: "6px 0 0", fontSize: 11, color: "var(--mu)" }}>{missing.map((m) => m.label).join(" · ")}</p>
        </div>
      )}
    </div>
  );
}
