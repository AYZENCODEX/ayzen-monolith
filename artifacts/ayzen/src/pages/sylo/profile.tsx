/**
 * pages/sylo/profile.tsx — /vault/profile
 * Sylo's own profile page. Same /api/profile backend as the shared page, Sylo UI.
 */
import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { customFetch } from "@workspace/api-client-react";
import { InlineError } from "@/components/console";

const FIELDS: { key: string; label: string; ph?: string; area?: boolean }[] = [
  { key: "username", label: "Username" },
  { key: "bio", label: "Bio", area: true },
  { key: "location", label: "Location" },
  { key: "websiteUrl", label: "Website", ph: "https://" },
  { key: "twitterHandle", label: "X / Twitter", ph: "@handle" },
  { key: "discordHandle", label: "Discord" },
  { key: "telegramHandle", label: "Telegram", ph: "@handle" },
  { key: "whatsappNumber", label: "WhatsApp" },
  { key: "facebookUrl", label: "Facebook" },
];

export default function SyloProfile() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sylo-profile"], queryFn: () => customFetch<Record<string, any>>("/api/profile") });
  const [form, setForm] = useState<Record<string, string>>({});
  const [isPublic, setIsPublic] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    if (q.data) { setForm(Object.fromEntries(FIELDS.map((f) => [f.key, String(q.data![f.key] ?? "")]))); setIsPublic(!!q.data.publicProfile); }
  }, [q.data]);

  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      await customFetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, avatarUrl: q.data?.avatarUrl ?? "", publicProfile: isPublic }) });
      await qc.invalidateQueries({ queryKey: ["sylo-profile"] });
      setMsg({ ok: true, text: "Profile saved" });
    } catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "Save failed" }); } finally { setBusy(false); }
  };

  const p = q.data;
  const initials = String(p?.username ?? "?").slice(0, 2).toUpperCase();
  return (
    <div className="stack page-enter">
      <div className="ph"><div><div className="eb">Account</div><h1>Profile</h1><p>How you appear in Sylo.</p></div>
        <div className="acts"><Link href="/vault/security" className="btn sm g">Security</Link></div></div>
      {q.error && <InlineError error={q.error} onRetry={() => void q.refetch()} />}
      {q.isPending && <div className="card"><div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div></div>}
      {p && (
        <>
          <div className="card"><div className="mhead" style={{ padding: "16px 18px", margin: 0 }}>
            <span className="mico" style={{ borderRadius: "50%" }}>{initials}</span>
            <div className="g"><h1 style={{ fontSize: 22 }}>{p.username}</h1><div className="mmeta">{p.email}{p.kycStatus ? ` · KYC ${p.kycStatus}` : ""}</div></div>
          </div></div>
          <div className="card sx-pane" style={{ padding: 18, display: "grid", gap: 12 }}>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer" }}>
              <span className="g"><b>Public profile</b><span style={{ display: "block", color: "var(--mu)", fontSize: 13 }}>Anyone with the link can see your name, bio, location and social links. Email and phone stay private.</span></span>
              <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} aria-label="Public profile" style={{ width: 20, height: 20, flex: "0 0 auto" }} />
            </label>
            {isPublic && p.username && (
              <div className="row" style={{ padding: "10px 12px", gap: 10, border: "1px solid var(--line, rgba(255,255,255,.1))", borderRadius: 12 }}>
                <a className="mono g" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} href={`/p/${encodeURIComponent(String(p.username).toLowerCase())}`} target="_blank" rel="noopener noreferrer">{window.location.origin}/p/{String(p.username).toLowerCase()}</a>
                <button type="button" className="btn sm g" onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}/p/${String(p.username).toLowerCase()}`); setCopied(true); setTimeout(() => setCopied(false), 1600); }}>{copied ? "Copied" : "Copy"}</button>
              </div>
            )}
            <div className="mono" style={{ fontSize: 11, color: "var(--di)" }}>Save the profile below to apply.</div>
          </div>
          <form className="card" onSubmit={save} style={{ padding: 18, display: "grid", gap: 14 }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <label key={f.key} className="fld" style={{ display: "grid", gap: 6, gridColumn: f.area ? "1 / -1" : undefined }}>
                  <span className="mono" style={{ fontSize: 11, color: "var(--mu)" }}>{f.label}</span>
                  {f.area
                    ? <textarea className="in" rows={3} value={form[f.key] ?? ""} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} />
                    : <input className="in" placeholder={f.ph} value={form[f.key] ?? ""} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} />}
                </label>
              ))}
            </div>
            {msg && <div className="mono" role={msg.ok ? "status" : "alert"} style={{ fontSize: 12, color: msg.ok ? "var(--ok)" : "var(--bad)" }}>{msg.text}</div>}
            <div><button type="submit" className="btn" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></div>
          </form>
        </>
      )}
    </div>
  );
}
