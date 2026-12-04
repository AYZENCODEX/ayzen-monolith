/**
 * pages/sylo/zynth.tsx — /vault/zynth
 * Sylo's Zynth AI workspace: a left panel (model, grouped prompts, new chat) and a conversation pane
 * (thread, confirm-before-run action cards, composer). Same /api/ai/chat + /api/ai/actions backend as
 * the floating assistant; the thread is kept in this browser so a reload does not lose it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Check, Loader2, Play, Plus, Send, X } from "lucide-react";
import { MODELS, buildActionBody, buildActionUrl, parseActionBlock, stripActionBlock, type ParsedAction } from "@/components/ai-chat";

interface Msg {
  role: "user" | "assistant";
  content: string;
  model?: string;
  action?: ParsedAction | null;
  result?: { ok: boolean; text: string } | null;
  running?: boolean;
  dismissed?: boolean;
}

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const STORE = "sylo.zynth.thread";

const GROUPS: { title: string; prompts: string[] }[] = [
  { title: "Vault", prompts: ["Show my vault entities", "Which entities are banned?", "Create a vault entry for Uniswap"] },
  { title: "Money", prompts: ["What's my ROI?", "Which account has the best profit?", "How much is my portfolio worth?"] },
  { title: "Work", prompts: ["What projects am I in?", "What tasks are pending?"] },
];

function load(): Msg[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    // action objects carry component refs (icons) and are not serialisable — they are re-parsed on load
    return Array.isArray(v) ? v.map((m: Msg) => ({ ...m, action: m.role === "assistant" && !m.result && !m.dismissed ? parseActionBlock(m.content) : null })) : [];
  } catch { return []; }
}

export default function SyloZynth() {
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState(MODELS[0].id);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(msgs.slice(-60).map(({ action: _a, running: _r, ...m }) => m))); } catch { /* storage blocked */ }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs]);

  const send = useCallback(async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content }];
    setMsgs(next); setInput(""); setBusy(true);
    try {
      const token = localStorage.getItem("ayzen_token") ?? "";
      const res = await fetch(`${BASE}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages: next.map((m) => ({ role: m.role, content: m.content })), model }),
      });
      const data = await res.json();
      const err = typeof data.error === "string" ? data.error : data.error?.message ?? null;
      const reply: string = data.choices?.[0]?.message?.content ?? err ?? "No response from AI.";
      setMsgs((m) => [...m, { role: "assistant", content: reply, model: data._model ?? model, action: parseActionBlock(reply) }]);
    } catch {
      setMsgs((m) => [...m, { role: "assistant", content: "Connection error. Please try again." }]);
    } finally { setBusy(false); }
  }, [input, busy, msgs, model]);

  const run = async (i: number, a: ParsedAction) => {
    setMsgs((m) => m.map((x, j) => (j === i ? { ...x, running: true } : x)));
    try {
      const token = localStorage.getItem("ayzen_token") ?? "";
      const res = await fetch(buildActionUrl(a), {
        method: a.method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        ...(a.method === "POST" ? { body: JSON.stringify(buildActionBody(a)) } : {}),
      });
      const d = await res.json();
      const ok = res.ok && d.success !== false;
      setMsgs((m) => m.map((x, j) => (j === i ? { ...x, running: false, result: { ok, text: d.message || (ok ? "Done." : d.error || "Action failed.") } } : x)));
    } catch (e) {
      setMsgs((m) => m.map((x, j) => (j === i ? { ...x, running: false, result: { ok: false, text: e instanceof Error ? e.message : "Action failed." } } : x)));
    }
  };

  const fresh = () => { setMsgs([]); try { localStorage.removeItem(STORE); } catch { /* ignore */ } };
  const cur = MODELS.find((m) => m.id === model);

  return (
    <div className="stack page-enter">
      <div className="ph"><div><div className="eb">Zynth AI</div><h1>Ask Zynth</h1><p>Answers from your own vault data, and actions you confirm before they run.</p></div>
        <div className="acts"><button type="button" className="btn sm g" onClick={fresh} disabled={msgs.length === 0}><Plus size={13} aria-hidden="true" /> New chat</button></div></div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,250px) minmax(0,1fr)", gap: 14, alignItems: "start" }} className="zy-grid">
        <style>{`@media(max-width:860px){.zy-grid{grid-template-columns:minmax(0,1fr)!important}}`}</style>

        <aside className="card" style={{ padding: 14, display: "grid", gap: 16 }}>
          <label style={{ display: "grid", gap: 6 }}>
            <span className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)" }}>Model</span>
            <select className="in" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Model">
              {MODELS.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.badge}</option>)}
            </select>
          </label>
          {GROUPS.map((g) => (
            <div key={g.title} style={{ display: "grid", gap: 6 }}>
              <span className="mono" style={{ fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--di)" }}>{g.title}</span>
              {g.prompts.map((p) => (
                <button key={p} type="button" className="btn sm g" style={{ justifyContent: "flex-start", textAlign: "left", whiteSpace: "normal", height: "auto", padding: "7px 10px" }} onClick={() => void send(p)} disabled={busy}>{p}</button>
              ))}
            </div>
          ))}
        </aside>

        <section className="card" style={{ display: "flex", flexDirection: "column", height: "calc(100vh - 250px)", minHeight: 440, padding: 0, overflow: "hidden" }}>
          <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "grid", gap: 12, alignContent: msgs.length ? "start" : "center" }} role="log" aria-live="polite" aria-label="Conversation">
            {msgs.length === 0 && (
              <div style={{ textAlign: "center", display: "grid", gap: 8, justifyItems: "center", color: "var(--mu)" }}>
                <span className="mico" style={{ width: 44, height: 44 }}><Bot size={22} aria-hidden="true" /></span>
                <b style={{ color: "var(--tx)", fontWeight: 600 }}>What do you want to know?</b>
                <span className="mono" style={{ fontSize: 12 }}>Ask about entities, accounts, ROI, tasks — or pick a prompt on the left.</span>
              </div>
            )}
            {msgs.map((m, i) => {
              const mine = m.role === "user";
              const text = mine ? m.content : stripActionBlock(m.content);
              return (
                <div key={i} style={{ display: "grid", justifyItems: mine ? "end" : "start", gap: 6 }}>
                  {text && (
                    <div style={{ maxWidth: "min(640px, 92%)", padding: "10px 14px", borderRadius: 12, whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 13.5, lineHeight: 1.55,
                      background: mine ? "var(--ac)" : "rgba(255,255,255,.05)", color: mine ? "#0b0d09" : "var(--tx)", border: mine ? "none" : "1px solid var(--line)" }}>{text}</div>
                  )}
                  {!mine && m.model && <span className="mono" style={{ fontSize: 10, color: "var(--di)" }}>{MODELS.find((x) => x.id === m.model)?.name ?? m.model}</span>}
                  {m.action && !m.result && !m.dismissed && (
                    <div className="card" style={{ padding: 12, maxWidth: "min(640px, 92%)", display: "grid", gap: 8, borderColor: "var(--ac)" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><m.action.icon className="w-4 h-4" /><b style={{ fontSize: 13 }}>{m.action.label}</b></div>
                      <span className="mono" style={{ fontSize: 12, color: "var(--mu)" }}>{m.action.description}</span>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button type="button" className="btn sm p" disabled={m.running} onClick={() => void run(i, m.action!)}>
                          {m.running ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Play size={13} aria-hidden="true" />} Run
                        </button>
                        <button type="button" className="btn sm g" disabled={m.running} onClick={() => setMsgs((x) => x.map((y, j) => (j === i ? { ...y, dismissed: true, action: null } : y)))}>Dismiss</button>
                      </div>
                    </div>
                  )}
                  {m.result && (
                    <div className="mono" role="status" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, color: m.result.ok ? "var(--ok)" : "var(--bad)" }}>
                      {m.result.ok ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}{m.result.text}
                    </div>
                  )}
                </div>
              );
            })}
            {busy && <div className="mono" style={{ fontSize: 12, color: "var(--mu)", display: "flex", gap: 6, alignItems: "center" }} role="status"><Loader2 size={13} className="animate-spin" aria-hidden="true" /> {cur?.name ?? "Zynth"} is thinking…</div>}
            <div ref={end} />
          </div>

          <form style={{ borderTop: "1px solid var(--line)", padding: 12, display: "flex", gap: 8, alignItems: "flex-end" }} onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <textarea className="in" rows={1} value={input} placeholder="Message Zynth…  (Enter to send, Shift+Enter for a new line)" aria-label="Message"
              style={{ flex: 1, resize: "none", maxHeight: 140, minHeight: 40 }}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
            <button type="submit" className="btn p" disabled={busy || !input.trim()} aria-label="Send"><Send size={15} aria-hidden="true" /></button>
          </form>
        </section>
      </div>
    </div>
  );
}
