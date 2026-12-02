/**
 * pages/sylo/access-list.tsx — /vault/access/:kind  (kind ∈ entity | local | kyc | game | enrollment)
 *
 * Pick one account to open its mailbox, 2FA codes and backup codes together.
 * Selecting a row opens that account's own page (mobile-first: a new page,
 * never a pane or modal). The target pages already exist:
 *   entity → /vault/entity/:id/access   enrollment → same entity access page (enrolled entities)
 *   local | kyc | game → /vault/access/:kind/:id  (2FA · Mail · Backup tabs only)
 */
import { useMemo, useState } from "react";
import { Link, Redirect, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { customFetch, useListVaultEntries } from "@workspace/api-client-react";
import { InlineError, EmptyState } from "@/components/console";

type Kind = "entity" | "local" | "kyc" | "game" | "enrollment";
interface Item { id: number; mark: string; name: string; sub: string; href: string }

const TITLE: Record<Kind, string> = { entity: "Entities", local: "Local accounts", kyc: "KYC accounts", game: "Game accounts", enrollment: "Enrolled entities" };
const LABEL: Record<Kind, string> = { entity: "Entity", local: "Local accounts", kyc: "KYC", game: "Game", enrollment: "Enrollment" };
const initials = (s: string) => (s.trim().slice(0, 2) || "··").toUpperCase();

function useItems(kind: Kind) {
  const entities = useListVaultEntries({ query: { enabled: kind === "entity" } } as never);
  const local = useQuery({
    queryKey: ["access-list", "local"], enabled: kind === "local",
    queryFn: () => customFetch<any[]>("/api/local-accounts"),
  });
  const kyc = useQuery({
    queryKey: ["access-list", "kyc"], enabled: kind === "kyc",
    queryFn: () => customFetch<any[]>("/api/kyc-entries"),
  });

  const game = useQuery({
    queryKey: ["access-list", "game"], enabled: kind === "game",
    queryFn: () => customFetch<any[]>("/api/game-entries"),
  });
  const enrolled = useQuery({
    queryKey: ["access-list", "enrollment"], enabled: kind === "enrollment",
    queryFn: () => customFetch<any[]>("/api/projects/mine/enrolled-entities"),
  });

  return useMemo(() => {
    if (kind === "game") {
      const rows = (game.data ?? []).map((g): Item => {
        const name = g.name || g.username || g.platform || g.email || `Game #${g.id}`;
        return { id: g.id, mark: initials(name), name, sub: g.category ?? g.platform ?? "Game", href: `/vault/access/game/${g.id}` };
      });
      return { rows, isPending: game.isPending, error: game.error, refetch: game.refetch };
    }
    if (kind === "enrollment") {
      const rows = (Array.isArray(enrolled.data) ? enrolled.data : []).map((e): Item => {
        const name = e.entityName || `Entity #${e.vaultEntryId}`;
        const n = Array.isArray(e.projects) ? e.projects.length : 0;
        return { id: e.vaultEntryId, mark: initials(name), name, sub: `${e.entitySerial ?? "Entity"} · ${n} project${n === 1 ? "" : "s"}`, href: `/vault/entity/${e.vaultEntryId}/access` };
      });
      return { rows, isPending: enrolled.isPending, error: enrolled.error, refetch: enrolled.refetch };
    }
    if (kind === "entity") {
      const rows = ((entities.data as any[] | undefined) ?? []).map((e): Item => ({
        id: e.id, mark: initials(e.projectName ?? "E"), name: e.projectName ?? `Entity #${e.id}`,
        sub: e.entitySerial ?? "Entity", href: `/vault/entity/${e.id}/access`,
      }));
      return { rows, isPending: entities.isPending, error: entities.error, refetch: entities.refetch };
    }
    if (kind === "local") {
      const rows = (local.data ?? []).map((a): Item => {
        const name = a.label || a.username || a.email || `Account #${a.id}`;
        return { id: a.id, mark: initials(name), name, sub: a.category ?? "Local", href: `/vault/access/local/${a.id}` };
      });
      return { rows, isPending: local.isPending, error: local.error, refetch: local.refetch };
    }
    const rows = (kyc.data ?? []).map((k): Item => {
      const name = k.username || k.email || `Entry #${k.id}`;
      return { id: k.id, mark: initials(name), name, sub: k.category ?? "KYC", href: `/vault/access/kyc/${k.id}` };
    });
    return { rows, isPending: kyc.isPending, error: kyc.error, refetch: kyc.refetch };
  }, [kind, entities.data, entities.isPending, entities.error, local.data, local.isPending, local.error, kyc.data, kyc.isPending, kyc.error, game.data, game.isPending, game.error, enrolled.data, enrolled.isPending, enrolled.error]);
}

export default function SyloAccessList() {
  const { kind } = useParams<{ kind: string }>();
  const k = (["entity", "local", "kyc", "game", "enrollment"] as const).find((x) => x === kind);
  if (!k) return <Redirect to="/vault/access/entity" />;
  return <List kind={k} />;
}

function List({ kind }: { kind: Kind }) {
  const [q, setQ] = useState("");
  const { rows, isPending, error, refetch } = useItems(kind);
  const shown = rows.filter((r) => !q || `${r.name} ${r.sub}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="stack">
      <div className="ph">
        <div>
          <div className="eb">Access · {LABEL[kind]}</div>
          <h1>{TITLE[kind]}</h1>
          <p>Choose one to open its 2FA, mail and backup codes.</p>
        </div>
      </div>
      <div className="card">
        <div className="tool">
          <label className="in" style={{ flex: 1 }}>
            <Search size={14} aria-hidden="true" />
            <input
              value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an account…" aria-label="Find an account"
              style={{ background: "transparent", border: 0, outline: 0, color: "inherit", font: "inherit", width: "100%" }}
            />
          </label>
        </div>
        {isPending && <div className="row" style={{ padding: "14px 18px" }}><div className="g"><b>Loading…</b></div></div>}
        {!isPending && error ? <InlineError error={error} onRetry={() => void refetch()} /> : null}
        {!isPending && !error && shown.length === 0 && (
          <EmptyState icon={Search} title={q ? "No matches" : "Nothing here yet"} description={q ? "Try a different search." : "Add an account first, then it will show up here."} />
        )}
        {shown.map((r) => (
          <Link key={r.id} href={r.href} className="row go" style={{ padding: "14px 18px" }}>
            <span className="mk">{r.mark}</span>
            <div className="g"><b>{r.name}</b><span>{r.sub}</span></div>
          </Link>
        ))}
      </div>
    </div>
  );
}
