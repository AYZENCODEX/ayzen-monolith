/**
 * components/sylo/security-account-tabs.tsx — the first three tabs of /vault/security:
 *   Credentials (change account password) · Backup codes · Email (primary + recovery)
 * The fourth tab ("Security": PIN, passkey, vault password, entity PIN, auth step) stays in vault-security.tsx.
 */
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong");

function Note({ kind, text }: { kind: "ok" | "err"; text: string }) {
  return <div className="mono" role={kind === "err" ? "alert" : "status"} style={{ fontSize: 12, color: kind === "ok" ? "var(--ok)" : "var(--bad)" }}>{text}</div>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="fld" style={{ display: "grid", gap: 6 }}><span className="mono" style={{ fontSize: 11, color: "var(--mu)" }}>{label}</span>{children}</label>;
}

/* ── Credentials: change password ─────────────────────────────────────────────── */
export function CredentialsTab() {
  const [oldPw, setOld] = useState(""); const [pw, setPw] = useState(""); const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null);
    if (pw.length < 6) return setMsg({ kind: "err", text: "New password must be at least 6 characters" });
    if (pw !== again) return setMsg({ kind: "err", text: "New passwords do not match" });
    setBusy(true);
    try {
      await customFetch("/api/users/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ oldPassword: oldPw, newPassword: pw }) });
      setOld(""); setPw(""); setAgain(""); setMsg({ kind: "ok", text: "Password updated" });
    } catch (err) { setMsg({ kind: "err", text: errMsg(err) }); } finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={submit} style={{ padding: 18, display: "grid", gap: 14, maxWidth: 520 }}>
      <div><b style={{ fontWeight: 600 }}>Change password</b><div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 4 }}>The password you sign in to Sylo with.</div></div>
      <Field label="Current password"><input className="in" type="password" autoComplete="current-password" value={oldPw} onChange={(e) => setOld(e.target.value)} required /></Field>
      <Field label="New password"><input className="in" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
      <Field label="Repeat new password"><input className="in" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></Field>
      {msg && <Note {...msg} />}
      <div><button type="submit" className="btn" disabled={busy || !oldPw || !pw}>{busy ? "Saving…" : "Update password"}</button></div>
    </form>
  );
}

/* ── Backup codes ─────────────────────────────────────────────────────────────── */
interface CodeRow { id: number; code: string; is_used: boolean }

export function BackupTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sec-backup-codes"], queryFn: () => customFetch<CodeRow[]>("/api/security/backup-codes") });
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const rows = Array.isArray(q.data) ? q.data : [];
  const unused = rows.filter((r) => !r.is_used);
  const gen = async () => {
    if (unused.length > 0 && !window.confirm("This replaces your unused backup codes. Continue?")) return;
    setBusy(true); setMsg(null);
    try { await customFetch("/api/security/backup-codes/generate", { method: "POST" }); await qc.invalidateQueries({ queryKey: ["sec-backup-codes"] }); setMsg({ kind: "ok", text: "10 new backup codes generated" }); }
    catch (err) { setMsg({ kind: "err", text: errMsg(err) }); } finally { setBusy(false); }
  };
  const copyAll = async () => { try { await navigator.clipboard.writeText(unused.map((r) => r.code).join("\n")); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch { /* ignore */ } };
  return (
    <div className="card" style={{ padding: 18, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}><b style={{ fontWeight: 600 }}>Backup codes</b><div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 4 }}>One-time codes for signing in if you lose your 2FA. {unused.length} unused.</div></div>
        {unused.length > 0 && <button type="button" className="btn sm" onClick={copyAll}>{copied ? "Copied" : "Copy all"}</button>}
        <button type="button" className="btn" onClick={gen} disabled={busy}>{busy ? "Generating…" : rows.length ? "Regenerate" : "Generate codes"}</button>
      </div>
      {msg && <Note {...msg} />}
      {q.isPending ? <div className="mono" role="status" style={{ fontSize: 12, color: "var(--di)" }}>Loading…</div>
        : rows.length === 0 ? <div className="mono" style={{ fontSize: 12, color: "var(--di)" }}>No backup codes yet.</div>
        : <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {rows.map((r) => <span key={r.id} className="mono pill" style={{ justifyContent: "center", textDecoration: r.is_used ? "line-through" : "none", opacity: r.is_used ? 0.5 : 1 }}>{r.code}</span>)}
          </div>}
    </div>
  );
}

/* ── Email: primary + recovery ────────────────────────────────────────────────── */
export function EmailTab() {
  const { user } = useAuth() as any;
  const qc = useQueryClient();
  const rec = useQuery({ queryKey: ["sec-recovery-email"], queryFn: () => customFetch<{ recoveryEmail: string | null }>("/api/security/recovery-email") });
  const [primary, setPrimary] = useState(""); const [pw, setPw] = useState("");
  const [recovery, setRecovery] = useState<string | null>(null);
  const [pMsg, setPMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [rMsg, setRMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<"p" | "r" | null>(null);
  const current = rec.data?.recoveryEmail ?? null;
  const recVal = recovery ?? current ?? "";

  const savePrimary = async (e: FormEvent) => {
    e.preventDefault(); setPMsg(null); setBusy("p");
    try {
      const r = await customFetch<{ email: string }>("/api/security/primary-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: primary, password: pw }) });
      setPMsg({ kind: "ok", text: `Primary email is now ${r.email}. Reload to see it everywhere.` }); setPrimary(""); setPw("");
    } catch (err) { setPMsg({ kind: "err", text: errMsg(err) }); } finally { setBusy(null); }
  };
  const writeRecovery = async (value: string) => {
    setRMsg(null); setBusy("r");
    try {
      await customFetch("/api/security/recovery-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: value }) });
      await qc.invalidateQueries({ queryKey: ["sec-recovery-email"] }); setRecovery(null);
      setRMsg({ kind: "ok", text: value ? (current ? "Recovery email updated" : "Recovery email added") : "Recovery email removed" });
    } catch (err) { setRMsg({ kind: "err", text: errMsg(err) }); } finally { setBusy(null); }
  };
  const saveRecovery = (e: FormEvent) => { e.preventDefault(); void writeRecovery(recVal.trim()); };
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      <form className="card" onSubmit={savePrimary} style={{ padding: 18, display: "grid", gap: 14, alignContent: "start" }}>
        <div><b style={{ fontWeight: 600 }}>Primary email</b><div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 4 }}>Current: {user?.email ?? "—"}</div></div>
        <Field label="New primary email"><input className="in" type="email" autoComplete="email" value={primary} onChange={(e) => setPrimary(e.target.value)} required /></Field>
        <Field label="Current password (to confirm)"><input className="in" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
        {pMsg && <Note {...pMsg} />}
        <div><button type="submit" className="btn" disabled={busy === "p" || !primary || !pw}>{busy === "p" ? "Saving…" : "Update primary email"}</button></div>
      </form>
      <form className="card" onSubmit={saveRecovery} style={{ padding: 18, display: "grid", gap: 14, alignContent: "start" }}>
        <div><b style={{ fontWeight: 600 }}>Recovery email</b>
          <div className="mono" style={{ fontSize: 11.5, color: "var(--mu)", marginTop: 4 }}>{rec.isPending ? "Loading…" : current ? `Current: ${current}` : "No recovery email yet — add one so you can always get back in."}</div></div>
        <Field label={current ? "New recovery email" : "Add recovery email"}><input className="in" type="email" value={recVal} onChange={(e) => setRecovery(e.target.value)} placeholder="recovery@example.com" /></Field>
        {rMsg && <Note {...rMsg} />}
        <div style={{ display: "flex", gap: 8 }}>
          <button type="submit" className="btn" disabled={busy === "r" || rec.isPending || !recVal.trim() || recVal.trim() === current}>{busy === "r" ? "Saving…" : current ? "Update recovery email" : "Add recovery email"}</button>
          {current && <button type="button" className="btn g" disabled={busy === "r"} onClick={() => void writeRecovery("")}>Remove</button>}
        </div>
      </form>
    </div>
  );
}
