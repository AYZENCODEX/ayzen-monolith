import { useEffect, useState } from "react";
import { useSearch } from "wouter";
import { useBatches } from "@/lib/coaching-api";
import { useBroadcast, useMessageTemplates } from "@/lib/coaching-phase3-api";
import { PageHead } from "@/components/coaching/okas/ui";
import { Area, Select } from "@/components/coaching/okas/form";

/** One announcement to each student's primary guardian. Opt-outs, plan caps and lapsed plans are respected and logged. */
export default function MessageBroadcast() {
  const search = useSearch();
  const templates = useMessageTemplates();
  const batches = useBatches("active");
  const send = useBroadcast();
  const [audience, setAudience] = useState<"all" | "batch">("all");
  const [batchId, setBatchId] = useState("");
  const [body, setBody] = useState("");
  const [info, setInfo] = useState<{ recipients: number; sample?: string } | null>(null);
  const [done, setDone] = useState<{ queued: number; skipped: number; recipients: number } | null>(null);
  const [err, setErr] = useState("");

  const tpl = new URLSearchParams(search).get("template");
  useEffect(() => {
    const t = (templates.data ?? []).find((x) => String(x.id) === tpl);
    if (t) setBody(t.body);
  }, [tpl, templates.data]);

  const payload = { audience, batchId: audience === "batch" ? Number(batchId) : null, body };
  async function preview() {
    setErr(""); setDone(null);
    try { setInfo(await send.mutateAsync({ ...payload, preview: true })); } catch (e) { setInfo(null); setErr((e as Error).message); }
  }
  async function go() {
    setErr("");
    try {
      const r = await send.mutateAsync(payload);
      setDone({ queued: r.queued ?? 0, skipped: r.skipped ?? 0, recipients: r.recipients });
      setInfo(null); setBody("");
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <>
      <PageHead eyebrow="People" title="Broadcast" sub="Send one announcement to guardians. Preview first, then send." />
      <div className="okas-card" style={{ padding: 16, display: "grid", gap: 12 }}>
        <Select id="b-aud" label="Send to" value={audience} onChange={(v) => { setAudience(v as "all" | "batch"); setInfo(null); }}>
          <option value="all">Every active student's guardian</option>
          <option value="batch">One batch</option>
        </Select>
        {audience === "batch" && (
          <Select id="b-batch" label="Batch" value={batchId} onChange={(v) => { setBatchId(v); setInfo(null); }}>
            <option value="">Choose a batch</option>
            {(batches.data ?? []).map((b: { id: number; name: string }) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        )}
        {(templates.data ?? []).length > 0 && (
          <Select id="b-tpl" label="Start from a template" value="" onChange={(v) => { const t = (templates.data ?? []).find((x) => String(x.id) === v); if (t) { setBody(t.body); setInfo(null); } }}>
            <option value="">—</option>
            {(templates.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        )}
        <Area id="b-body" label="Message" value={body} onChange={(v) => { setBody(v); setInfo(null); }} rows={5} maxLength={900} hint="{student} becomes the student's name." />
        {err && <p role="alert" className="okas-err">{err}</p>}
        {info && (
          <div className="okas-card" style={{ padding: 12 }}>
            <div className="okas-hint">{info.recipients} guardian{info.recipients === 1 ? "" : "s"} will be queued. Example:</div>
            <p style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{info.sample}</p>
          </div>
        )}
        {done && <p role="status" className="okas-hint">Queued {done.queued} of {done.recipients}. {done.skipped > 0 ? `${done.skipped} skipped (no guardian, no number, opted out or over the plan limit). See the Log tab.` : ""}</p>}
        <div className="okas-row" style={{ gap: 8 }}>
          <button type="button" className="okas-btn" disabled={send.isPending || !body.trim() || (audience === "batch" && !batchId)} onClick={preview}>Preview</button>
          <button type="button" className="okas-btn" data-variant="primary" disabled={send.isPending || !info || info.recipients === 0} onClick={go}>Send to {info?.recipients ?? 0}</button>
        </div>
      </div>
    </>
  );
}
