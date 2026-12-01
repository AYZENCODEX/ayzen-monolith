/**
 * pages/sylo/entity-hub.tsx — /vault/entity/{dashboard|credentials|info}
 *
 * The Entity group in the sidebar has three children. Each one opens on the same
 * thing — the entity list, every entity with its app-wide serial number (#0007) —
 * and picking one opens that slice of the entity:
 *   Dashboard   → Overview · Project · PnL · Health          (select 2+: Share, Sell · select 1: Receipt, Access)
 *   Credentials → accounts on the entity → Main · Recovery · History   (select: Share, Ban · 1: Access)
 *   Info        → Info per platform + Seller
 */
import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { customFetch } from "@workspace/api-client-react";
import { InlineError, EmptyState, PageHeader } from "@/components/console";
import { useToast } from "@/hooks/use-toast";
import { ShareEntityDialog, type ShareTarget } from "@/components/vault/share-entity-dialog";
import { ReceiptLinkDialog } from "@/components/receipt-link-dialog";
import { vaultEntityReceiptApi } from "@/lib/receipt-api";
import { SYLO_HOME } from "@/lib/sylo-routes";

export type HubMode = "dashboard" | "credentials" | "info";

const META: Record<HubMode, { title: string; blurb: string; open: string }> = {
  dashboard: { title: "Entity dashboard", blurb: "Pick an entity to see its overview, projects, PnL and health.", open: "dashboard" },
  credentials: { title: "Entity credentials", blurb: "Pick an entity to see its accounts and their credentials, recovery and history.", open: "credentials" },
  info: { title: "Entity info", blurb: "Pick an entity to see its info per platform and where it was bought from.", open: "info" },
};

export const entityNo = (n: unknown) => (n === null || n === undefined || n === "" ? "" : `#${String(n).padStart(4, "0")}`);

interface Ent {
  id: number; entityNo?: number | null; entitySerial?: string | null; projectName: string; status?: string | null;
  email?: string | null; twitterUsername?: string | null; discordUsername?: string | null; telegramUsername?: string | null;
  sellerName?: string | null; otherAccounts?: string | null;
}

/** Short "what's on it" line for the list. */
function summary(e: Ent, mode: HubMode): string {
  if (mode === "info") return [e.sellerName && `Seller: ${e.sellerName}`, e.entitySerial].filter(Boolean).join(" · ") || (e.entitySerial ?? "—");
  const parts: string[] = [];
  if (e.email) parts.push("Mail");
  if (e.twitterUsername) parts.push("Twitter");
  if (e.discordUsername) parts.push("Discord");
  if (e.telegramUsername) parts.push("Telegram");
  try { const o = e.otherAccounts ? JSON.parse(e.otherAccounts) : []; if (Array.isArray(o) && o.length) parts.push(`+${o.length} other`); } catch { /* ignore */ }
  return parts.join(" · ") || (e.entitySerial ?? "—");
}

export default function EntityHub({ mode }: { mode: HubMode }) {
  const m = META[mode];
  const { toast } = useToast();
  const qc = useQueryClient();
  const [, go] = useLocation();
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [share, setShare] = useState<ShareTarget[] | null>(null);
  const [receiptFor, setReceiptFor] = useState<Ent | null>(null);
  const query = useQuery({ queryKey: ["sylo", "entity-hub"], queryFn: () => customFetch<Ent[]>("/api/vault") });

  const rows = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const needle = q.trim().toLowerCase().replace(/^#/, "");
  const shown = rows.filter((r) => !needle || `${r.projectName} ${r.entitySerial ?? ""} ${r.entityNo ?? ""} ${r.email ?? ""} ${r.sellerName ?? ""}`.toLowerCase().includes(needle));
  const selectable = mode !== "info";
  const ids = Array.from(picked);
  const one = ids.length === 1 ? rows.find((r) => r.id === ids[0]) : undefined;
  const toggle = (id: number) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const targets = (): ShareTarget[] => ids.map((id) => ({ entityType: "entity", entityId: id }));

  async function banSelected() {
    const allBanned = ids.every((id) => rows.find((r) => r.id === id)?.status === "banned");
    try {
      await customFetch("/api/vault/bulk-action", { method: "PATCH", body: JSON.stringify({ ids, action: "status", status: allBanned ? "active" : "banned" }) });
      toast({ title: allBanned ? "Unbanned" : "Banned", description: `${ids.length} entit${ids.length === 1 ? "y" : "ies"}` });
      setPicked(new Set()); void qc.invalidateQueries({ queryKey: ["sylo"] }); void query.refetch();
    } catch { toast({ variant: "destructive", title: "Couldn’t update ban status" }); }
  }

  const bar = (() => {
    if (!selectable || ids.length === 0) return null;
    const btn = (label: string, onClick: () => void, primary = false) => (
      <button key={label} type="button" className={`btn sm${primary ? " p" : ""}`} onClick={onClick}>{label}</button>
    );
    const acts: ReactNode[] = [];
    if (mode === "dashboard") {
      if (ids.length >= 2) { acts.push(btn("Share", () => setShare(targets()), true)); acts.push(btn("Sell", () => go(`/marketplace/vault?sell=${ids.join(",")}`))); }
      else { acts.push(btn("Receipt", () => one && setReceiptFor(one), true)); acts.push(btn("Access", () => go(`/vault/entity/${ids[0]}/access`))); }
    } else {
      acts.push(btn("Share", () => setShare(targets()), true));
      acts.push(btn(ids.every((id) => rows.find((r) => r.id === id)?.status === "banned") ? "Unban" : "Ban", () => void banSelected()));
      if (ids.length === 1) acts.push(btn("Access", () => go(`/vault/entity/${ids[0]}/access`)));
    }
    return (
      <div className="tool" style={{ flexWrap: "wrap" }}>
        <span className="mono" style={{ flex: 1, color: "var(--mu)", fontSize: 12 }}>{ids.length} selected</span>
        {acts}
        <button type="button" className="btn sm g" onClick={() => setPicked(new Set())}>Clear</button>
      </div>
    );
  })();

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        eyebrow="Entity" title={m.title} description={m.blurb}
        actions={<Link href="/vault/account/entity/new" className="btn p">+ Add entity</Link>}
        breadcrumbs={[{ label: "Sylo", href: SYLO_HOME }, { label: "Entity" }, { label: mode[0].toUpperCase() + mode.slice(1) }]}
      />
      <div className="card">
        <div className="tool" style={{ flexWrap: "wrap" }}>
          <label className="in" style={{ flex: 1, minWidth: 180 }}>
            <Search size={14} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by name, #number, serial or seller…" aria-label="Find entity" />
          </label>
          {selectable && shown.length > 0 && (
            <button type="button" className="btn sm g" onClick={() => setPicked(picked.size === shown.length ? new Set() : new Set(shown.map((r) => r.id)))}>
              {picked.size === shown.length ? "Clear" : "Select all"}
            </button>
          )}
        </div>
        {bar}
        {query.isPending && <div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div>}
        {!query.isPending && query.error ? <InlineError error={query.error} onRetry={() => void query.refetch()} /> : null}
        {!query.isPending && !query.error && shown.length === 0 && (
          <EmptyState icon={Search} title={needle ? "No matches" : "No entities yet"} description={needle ? "Try a different search." : "Add your first entity to see it here."} />
        )}
        {shown.map((r) => (
          <div key={r.id} className="row" style={{ padding: "12px 18px", gap: 12 }}>
            {selectable && <input type="checkbox" checked={picked.has(r.id)} onChange={() => toggle(r.id)} aria-label={`Select ${r.projectName}`} />}
            <Link href={`/vault/entity/${r.id}/${m.open}`} className="row go" style={{ padding: 0, border: 0, flex: 1, minWidth: 0 }}>
              <span className="mk mono" style={{ minWidth: 46 }}>{entityNo(r.entityNo) || "—"}</span>
              <div className="g"><b>{r.projectName}</b><span>{summary(r, mode)}</span></div>
              {r.status && r.status !== "active" && <span className="pill warn">{r.status}</span>}
            </Link>
          </div>
        ))}
      </div>
      <ShareEntityDialog open={share !== null} onClose={() => setShare(null)} items={share ?? []} onShared={() => setPicked(new Set())} />
      <ReceiptLinkDialog open={receiptFor !== null} onOpenChange={(o) => { if (!o) setReceiptFor(null); }} itemId={receiptFor?.id ?? null}
        itemLabel={receiptFor?.projectName} api={vaultEntityReceiptApi} title="Share Vault Entity Receipt" />
    </div>
  );
}

export const EntityHubDashboard = () => <EntityHub mode="dashboard" />;
export const EntityHubCredentials = () => <EntityHub mode="credentials" />;
export const EntityHubInfo = () => <EntityHub mode="info" />;
