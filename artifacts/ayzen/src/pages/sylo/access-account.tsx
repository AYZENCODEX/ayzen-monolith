/**
 * pages/sylo/access-account.tsx — /vault/access/:kind/:id  (kind ∈ local | kyc | game)
 *
 * Same idea as the entity access page: pick the account in the list first, then this
 * page opens with just three tabs — 2FA · Mail · Backup. Nothing else.
 */
import { useMemo, useState } from "react";
import { Link, Redirect, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { EntityPinGate } from "@/components/vault/entity-pin-gate";
import { TOTPCard } from "@/components/vault/totp-card";
import { VaultMailEntityBody } from "@/pages/user/vault-mail-entity";
import { splitCodes } from "@/pages/user/vault-backup";

type Kind = "local" | "kyc" | "game";
type Tab = "2fa" | "mail" | "backup";
const ENDPOINT: Record<Kind, string> = { local: "/api/local-accounts", kyc: "/api/kyc-entries", game: "/api/game-entries" };
const LABEL: Record<Kind, string> = { local: "Local accounts", kyc: "KYC", game: "Game" };
const TABS: { id: Tab; label: string }[] = [{ id: "2fa", label: "2FA" }, { id: "mail", label: "Mail" }, { id: "backup", label: "Backup codes" }];

interface Totp { id: string; label: string; issuer: string; secret: string }
interface Group { id: string; label: string; codes: string[] }

function nameOf(kind: Kind, a: any): string {
  return kind === "local" ? (a.label || a.username || a.email || `Account #${a.id}`)
    : (a.name || a.username || a.platform || a.email || a.category || `#${a.id}`);
}

function totpsOf(kind: Kind, a: any): Totp[] {
  if (kind === "local") {
    const out: Totp[] = [];
    if (a.twofa) out.push({ id: "main", label: "Main", issuer: a.email ?? "", secret: a.twofa });
    if (a.recovery_email_twofa) out.push({ id: "rec", label: "Recovery", issuer: a.recovery_email ?? "", secret: a.recovery_email_twofa });
    return out;
  }
  return a.email_2fa ? [{ id: "main", label: "Email", issuer: a.email ?? "", secret: a.email_2fa }] : [];
}

function groupsOf(kind: Kind, a: any): Group[] {
  if (kind === "local") { const c = splitCodes(a.backup_codes); return c.length ? [{ id: "b", label: "Backup codes", codes: c }] : []; }
  if (kind === "kyc") {
    const g: Group[] = [];
    if (a.account_backup_code) g.push({ id: "a", label: "Account backup", codes: [a.account_backup_code] });
    if (a.email_backup_code) g.push({ id: "e", label: "Email backup", codes: [a.email_backup_code] });
    if (a.recovery_backup_code) g.push({ id: "r", label: "Recovery backup", codes: [a.recovery_backup_code] });
    return g;
  }
  return a.email_backup_code ? [{ id: "e", label: "Email backup", codes: [a.email_backup_code] }] : [];
}

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(value); } catch { /* ignore */ } setDone(true); setTimeout(() => setDone(false), 1400); }}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="card"><div className="row" style={{ padding: "26px 18px" }}><div className="g"><b style={{ fontWeight: 500 }}>{text}</b></div></div></div>;
}

function Body() {
  const { kind, id } = useParams<{ kind: string; id: string }>();
  const k = (["local", "kyc", "game"] as const).find((x) => x === kind);
  const [tab, setTab] = useState<Tab>("2fa");
  const q = useQuery({
    queryKey: ["access-account", k, id], enabled: !!k,
    queryFn: async () => { const d = await customFetch<any>(ENDPOINT[k!]); return Array.isArray(d) ? d : (d?.accounts ?? []); },
  });
  const acct = useMemo(() => (q.data as any[] | undefined)?.find((x) => String(x.id) === String(id)), [q.data, id]);
  if (!k) return <Redirect to="/vault/access/entity" />;

  const totps = acct ? totpsOf(k, acct) : [];
  const groups = acct ? groupsOf(k, acct) : [];

  return (
    <div className="stack page-enter">
      <Link href={`/vault/access/${k}`} className="back">‹ Access · {LABEL[k]}</Link>
      <div className="ph">
        <div>
          <div className="eb">Access · {LABEL[k]}</div>
          <h1>{acct ? nameOf(k, acct) : "…"}</h1>
        </div>
      </div>
      <div className="gtabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`gtab${tab === t.id ? " on" : ""}`} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      {q.isPending && <div className="card"><div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div></div>}
      {!q.isPending && !acct && <Empty text="Account not found" />}
      {acct && tab === "2fa" && (totps.length === 0 ? <Empty text="No 2FA codes saved on this account" /> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {totps.map((t) => <TOTPCard key={t.id} label={t.label} issuer={t.issuer} secret={t.secret} />)}
        </div>
      ))}
      {acct && tab === "mail" && <VaultMailEntityBody category={k} id={Number(acct.id)} />}
      {acct && tab === "backup" && (groups.length === 0 ? <Empty text="No backup codes saved on this account" /> : (
        <div style={{ display: "grid", gap: 14 }}>
          {groups.map((g) => (
            <div key={g.id} className="card">
              <div className="tool"><span className="mono" style={{ flex: 1, fontSize: 11, color: "var(--mu)", textTransform: "uppercase", letterSpacing: ".08em" }}>{g.label}</span>
                {g.codes.length > 1 && <Copy value={g.codes.join("\n")} />}</div>
              {g.codes.map((c, i) => (
                <div key={i} className="row" style={{ padding: "12px 18px" }}>
                  <div className="g"><span className="mono" style={{ overflowWrap: "anywhere" }}>{c}</span></div><Copy value={c} />
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function AccessAccount() {
  return <EntityPinGate><Body /></EntityPinGate>;
}
