/**
 * pages/sylo/entry-hub.tsx — KYC / Game account list for the sidebar's Dashboard · Credentials · Info items.
 *   /vault/kyc/{dashboard|credentials|info}   /vault/game/{dashboard|credentials|info}
 * Pick an account → /vault/<kind>/:id/<view> (the detail page opens on that tab).
 */
import { useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { customFetch } from "@workspace/api-client-react";
import { InlineError, EmptyState, PageHeader } from "@/components/console";
import { CategoryLogo } from "@/components/sylo/category-logo";
import { SYLO_HOME, accountPath } from "@/lib/sylo-routes";

type Kind = "kyc" | "game";
type View = "dashboard" | "credentials" | "info";
const CFG: Record<Kind, { label: string; list: string; key: string; add: string }> = {
  kyc: { label: "KYC", list: "/api/kyc-entries", key: "entries", add: "/vault/account/kyc/new" },
  game: { label: "Game accounts", list: "/api/game-entries", key: "", add: "/vault/account/game/new" },
};
const BLURB: Record<View, string> = {
  dashboard: "Pick an account to see its overview.",
  credentials: "Pick an account to see its credentials.",
  info: "Pick an account to see its details and dates.",
};

export function EntryHub({ kind }: { kind: Kind }) {
  const [path] = useLocation();
  const last = path.split("/").pop() ?? "";
  const view: View = last === "credentials" || last === "info" ? last : "dashboard";
  const c = CFG[kind];
  const [q, setQ] = useState("");
  const query = useQuery({
    queryKey: ["sylo", "entry-hub", kind],
    queryFn: async () => { const d = await customFetch<any>(c.list); return (Array.isArray(d) ? d : c.key ? (d?.[c.key] ?? []) : []) as any[]; },
  });
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const needle = q.trim().toLowerCase();
  const nameOf = (r: any) => r.name || r.username || r.email || `Entry #${r.id}`;
  const sub = (r: any) => kind === "kyc"
    ? [r.category, r.platform, r.location].filter(Boolean).join(" · ")
    : [r.category, r.rank, r.level && `Lv ${r.level}`].filter(Boolean).join(" · ");
  const shown = rows.filter((r) => !needle || `${nameOf(r)} ${sub(r)}`.toLowerCase().includes(needle));
  return (
    <div className="space-y-6 page-enter">
      <PageHeader eyebrow={c.label} title={`${c.label} ${view}`} description={BLURB[view]}
        actions={<Link href={c.add} className="btn p">+ Add</Link>}
        breadcrumbs={[{ label: "Sylo", href: SYLO_HOME }, { label: c.label, href: accountPath(kind, "management") }, { label: view[0].toUpperCase() + view.slice(1) }]} />
      <div className="card">
        <div className="tool">
          <label className="in" style={{ flex: 1, minWidth: 180 }}>
            <Search size={14} aria-hidden="true" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an account…" aria-label="Find account" />
          </label>
        </div>
        {query.isPending && <div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div>}
        {!query.isPending && query.error ? <InlineError error={query.error} onRetry={() => void query.refetch()} /> : null}
        {!query.isPending && !query.error && shown.length === 0 && (
          <EmptyState icon={Search} title={needle ? "No matches" : `No ${c.label} yet`} description={needle ? "Try a different search." : "Add your first one to see it here."} />
        )}
        {shown.map((r) => (
          <Link key={r.id} href={`/vault/${kind}/${r.id}/${view}`} className="row go" style={{ padding: "12px 18px", gap: 14 }}>
            <CategoryLogo category={r.category || "Other"} size={36} />
            <div className="g"><b>{nameOf(r)}</b><span>{sub(r)}</span></div>
          </Link>
        ))}
      </div>
    </div>
  );
}
