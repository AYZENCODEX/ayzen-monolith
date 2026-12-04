/**
 * pages/sylo/dev-keys.tsx — /vault/developer
 * Sylo's own developer keys: listed and created with module=sylo, so they never mix with other modules' keys.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customFetch } from "@workspace/api-client-react";
import { InlineError } from "@/components/console";

interface Key { id: number; name: string; keyPrefix: string; type: "full" | "scoped"; lastUsedAt: string | null; revoked: boolean; createdAt: string }
const when = (s: string | null) => (s ? new Date(s).toLocaleString() : "Never");
const json = { "Content-Type": "application/json" };

export default function SyloDevKeys() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["sylo-dev-keys"], queryFn: async () => (await customFetch<{ keys: Key[] }>("/api/api-keys?module=sylo")).keys ?? [] });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const mcp = `${window.location.origin}/api/mcp`;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); await qc.invalidateQueries({ queryKey: ["sylo-dev-keys"] }); }
    catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong"); } finally { setBusy(false); }
  };
  const create = () => act(async () => {
    const r = await customFetch<{ key: string }>("/api/api-keys", { method: "POST", headers: json, body: JSON.stringify({ name, type: "full", module: "sylo" }) });
    setFresh(r.key); setName("");
  });
  const copy = async (v: string) => { try { await navigator.clipboard.writeText(v); } catch { /* ignore */ } setCopied(true); setTimeout(() => setCopied(false), 1400); };
  const keys = q.data ?? [];

  return (
    <div className="stack page-enter">
      <div className="ph"><div><div className="eb">Settings</div><h1>Developer keys</h1><p>API keys that belong to Sylo only. Use them with the Sylo API or an MCP client.</p></div></div>

      {fresh && (
        <div className="card" role="status"><div className="row" style={{ padding: "14px 18px", alignItems: "flex-start" }}>
          <div className="g"><b>Copy your new key now — it is shown once</b><span className="mono" style={{ overflowWrap: "anywhere", fontSize: 12 }}>{fresh}</span></div>
          <button type="button" className="btn sm" onClick={() => copy(fresh)}>{copied ? "Copied" : "Copy"}</button>
          <button type="button" className="btn sm g" onClick={() => setFresh(null)}>Done</button>
        </div></div>
      )}

      <form className="card" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void create(); }}>
        <div className="row" style={{ padding: "14px 18px", gap: 10, flexWrap: "wrap" }}>
          <input className="in" style={{ flex: 1, minWidth: 200 }} placeholder="Key name (e.g. Sheets sync)" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} aria-label="Key name" />
          <button type="submit" className="btn" disabled={busy || !name.trim()}>Create Sylo key</button>
        </div>
      </form>
      {err && <InlineError error={new Error(err)} />}

      <div className="card">
        <div className="tool"><span className="mono" style={{ flex: 1, fontSize: 11, color: "var(--mu)", textTransform: "uppercase", letterSpacing: ".08em" }}>Sylo keys · {keys.filter((k) => !k.revoked).length} active</span></div>
        {q.isPending && <div className="row" style={{ padding: "14px 18px" }} role="status"><div className="g"><b>Loading…</b></div></div>}
        {q.error && <InlineError error={q.error} onRetry={() => void q.refetch()} />}
        {!q.isPending && !q.error && keys.length === 0 && <div className="row" style={{ padding: "22px 18px" }}><div className="g"><b style={{ fontWeight: 500 }}>No Sylo keys yet</b><span className="mono" style={{ fontSize: 12, color: "var(--mu)" }}>Create one above.</span></div></div>}
        {keys.map((k) => (
          <div key={k.id} className="row" style={{ padding: "12px 18px", opacity: k.revoked ? 0.55 : 1 }}>
            <div className="g">
              <b>{k.name}</b>
              <span className="mono" style={{ fontSize: 11.5, color: "var(--mu)" }}>{k.keyPrefix}… · {k.type} · last used {when(k.lastUsedAt)}</span>
            </div>
            {k.revoked ? <span className="pill">Revoked</span> : (
              <>
                <button type="button" className="btn sm" disabled={busy} onClick={() => void act(async () => { const r = await customFetch<{ key: string }>(`/api/api-keys/${k.id}/rotate`, { method: "POST" }); setFresh(r.key); })}>Rotate</button>
                <button type="button" className="btn sm g" disabled={busy} onClick={() => { if (window.confirm(`Revoke "${k.name}"?`)) void act(() => customFetch(`/api/api-keys/${k.id}/revoke`, { method: "POST" })); }}>Revoke</button>
              </>
            )}
            <button type="button" className="btn sm g" disabled={busy} onClick={() => { if (window.confirm(`Delete "${k.name}" permanently?`)) void act(() => customFetch(`/api/api-keys/${k.id}`, { method: "DELETE" })); }}>Delete</button>
          </div>
        ))}
      </div>

      <div className="card"><div className="row" style={{ padding: "14px 18px" }}>
        <div className="g"><b>MCP endpoint</b><span className="mono" style={{ fontSize: 12, overflowWrap: "anywhere" }}>{mcp}</span><span className="mono" style={{ fontSize: 11.5, color: "var(--mu)" }}>Send your key as <code>Authorization: Bearer &lt;key&gt;</code>.</span></div>
        <button type="button" className="btn sm" onClick={() => copy(mcp)}>Copy</button>
      </div></div>
    </div>
  );
}
