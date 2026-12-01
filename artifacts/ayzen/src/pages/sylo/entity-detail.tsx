/** pages/sylo/entity-detail.tsx — /vault/entity/:id (full tooling lives at /vault/entity/:id/manage) */
import { useParams, useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch, ApiError } from "@workspace/api-client-react";
import { NotFoundPage, InlineError } from "@/components/console";
import { accountPath } from "@/lib/sylo-routes";
import { Back, Card } from "./credit-ui";
import { ENTITY_FIELDS } from "@/config/fields/entity-create";
import { EntryDetail, day, OutOfCredits, isOutOfCredits, type DetailRow, type DetailSection } from "./entry-detail";

interface Entity {
  id: number; projectName: string; entitySerial?: string | null; entityNo?: number | null; email?: string | null; status?: string | null;
  twitterUsername?: string | null; discordUsername?: string | null; telegramUsername?: string | null;
  walletAddresses?: string[]; backupCodes?: string[]; notes?: string | null; createdAt: string; updatedAt?: string;
  [k: string]: unknown;
}

const GROUPS: [tab: string, label: string][] = [["account", "Email"], ["twitter", "Twitter"], ["discord", "Discord"], ["telegram", "Telegram"]];
const SUBS: Record<string, string> = { main: "Main", info: "Info", recovery: "Recovery" };
const isSecretKey = (f: { type: string; key: string }) => f.type === "password" || /2fa|backup/i.test(f.key);

/** Every platform field the record carries, grouped Platform → Main / Info / Recovery from the create-form config. */
function platformSections(e: Entity): DetailSection[] {
  const out: DetailSection[] = [];
  for (const [tab, label] of GROUPS) {
    for (const sub of ["main", "info", "recovery"]) {
      const rows: DetailRow[] = ENTITY_FIELDS.filter((f) => f.tab === tab && f.subtab === sub && f.type !== "toggle").map((f) => {
        const v = e[f.key];
        return { label: f.label, value: v === null || v === undefined || v === "" ? null : String(v), secret: isSecretKey(f), totp: /2fa$/i.test(f.key) };
      });
      out.push({ title: `${label} · ${SUBS[sub]}`, group: label, rows });
    }
  }
  return out;
}

export default function SyloEntityDetail() {
  const { id = "" } = useParams<{ id: string }>();
  const [, go] = useLocation();
  const qc = useQueryClient();
  const back = accountPath("entity", "management");
  const q = useQuery({
    queryKey: ["sylo", "entity", id],
    queryFn: () => customFetch<Entity>(`/api/vault/${encodeURIComponent(id)}`),
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });
  const del = useMutation({
    mutationFn: () => customFetch(`/api/vault/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["sylo"] }); go(back); },
  });

  if (q.error instanceof ApiError && q.error.status === 404) return <NotFoundPage embedded />;
  if (q.isPending) return <div className="stack" role="status"><Back href={back} label="Entities" /><div className="card"><div className="body">Loading…</div></div></div>;
  if (isOutOfCredits(q.error)) return <OutOfCredits backHref={back} backLabel="Entities" />;
  if (q.error || !q.data) return <div className="stack"><Back href={back} label="Entities" /><InlineError error={q.error} onRetry={() => void q.refetch()} /></div>;

  const e = q.data;
  const wallets = e.walletAddresses ?? [];
  const codes = e.backupCodes ?? [];
  const flagged = e.status && e.status !== "active";
  return (
    <EntryDetail
      tone="t-brass" backHref={back} backLabel="Entities" eyebrow={`Entity${e.entityNo != null ? ` · #${String(e.entityNo).padStart(4, "0")}` : ""}${e.entitySerial ? ` · ${e.entitySerial}` : ""}`}
      title={e.projectName} sub={e.email ?? undefined}
      badge={flagged ? <span className="pill warn">{e.status}</span> : <span className="pill ok">Active</span>}
      manageHref={`/vault/entity/${e.id}/manage`} editHref={`/vault/account/entity/${e.id}/edit`}
      kpis={[
        ["Wallets", String(wallets.length)], ["Backup codes", String(codes.length)],
        ["Added", day(e.createdAt) ?? "—"], ["Updated", day(e.updatedAt) ?? "—"],
      ]}
      quick={[
        { label: "Email", value: e.email }, { label: "Twitter", value: e.twitterUsername },
        { label: "Discord", value: e.discordUsername }, { label: "Telegram", value: e.telegramUsername },
        ...platformSections(e).flatMap((x) => x.rows).filter((r) => r.totp && r.value).map((r, i) => ({ ...r, label: `${r.label} #${i + 1}` })),
      ]}
      sections={[
        ...platformSections(e),
        { title: "Wallet addresses", group: "Wallet", note: String(wallets.length), rows: wallets.map((w, i) => ({ label: `Address ${i + 1}`, value: w })) },
        { title: "Backup codes", group: "Wallet", note: String(codes.length), rows: codes.map((c, i) => ({ label: `Code ${i + 1}`, value: c, secret: true })) },
        { title: "Notes", group: "Notes", rows: [{ label: "Notes", value: e.notes }] },
      ]}
      onDelete={() => del.mutate()} deleting={del.isPending}
      deleteError={del.error ? "Couldn’t delete this entity. Try again." : null}
    />
  );
}
