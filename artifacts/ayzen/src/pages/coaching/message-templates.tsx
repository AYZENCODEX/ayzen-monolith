import { useState } from "react";
import { Plus } from "lucide-react";
import { useAddMessageTemplate, useDeleteMessageTemplate, useMessageTemplates } from "@/lib/coaching-phase3-api";
import { Empty, ErrorNote, Loading, PageHead } from "@/components/coaching/okas/ui";
import { Area, Field, Text } from "@/components/coaching/okas/form";
import { Link } from "wouter";

/** Saved wording for broadcasts. {student} is replaced with each student's name. */
export default function MessageTemplates() {
  const list = useMessageTemplates();
  const add = useAddMessageTemplate();
  const del = useDeleteMessageTemplate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState("");
  async function save() {
    setErr("");
    try { await add.mutateAsync({ name, body }); setName(""); setBody(""); setOpen(false); } catch (e) { setErr((e as Error).message); }
  }
  return (
    <>
      <PageHead eyebrow="People" title="Message templates" sub="Reusable wording for announcements. Use {student} for the student's name."
        actions={<button type="button" className="okas-btn" data-variant="primary" onClick={() => setOpen((v) => !v)}><Plus size={14} /> New template</button>} />
      {open && (
        <div className="okas-card" style={{ padding: 16, display: "grid", gap: 12, marginBottom: 16 }}>
          <Field id="t-name" label="Name"><Text id="t-name" value={name} onChange={setName} placeholder="Holiday notice" /></Field>
          <Area id="t-body" label="Message" value={body} onChange={setBody} rows={4} maxLength={900} />
          {err && <p role="alert" className="okas-err">{err}</p>}
          <div className="okas-row" style={{ gap: 8 }}>
            <button type="button" className="okas-btn" data-variant="primary" disabled={add.isPending} onClick={save}>{add.isPending ? "Saving…" : "Save template"}</button>
            <button type="button" className="okas-btn" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>
      )}
      {list.isLoading ? <Loading rows={3} /> : list.isError ? <ErrorNote onRetry={() => list.refetch()}>Could not load templates.</ErrorNote> :
        (list.data ?? []).length === 0 ? <Empty title="No templates yet">Save a message you send often, then use it from Broadcast.</Empty> : (
          <div style={{ display: "grid", gap: 10 }}>
            {(list.data ?? []).map((t) => (
              <div key={t.id} className="okas-card" style={{ padding: 14 }}>
                <div className="okas-row" style={{ justifyContent: "space-between", gap: 8 }}>
                  <b>{t.name}</b>
                  <div className="okas-row" style={{ gap: 6 }}>
                    <Link href={`/coaching/messages/broadcast?template=${t.id}`} className="okas-btn" data-size="sm">Use</Link>
                    <button type="button" className="okas-btn" data-size="sm" onClick={() => { if (window.confirm("Delete this template?")) del.mutate(t.id); }}>Delete</button>
                  </div>
                </div>
                <p className="okas-hint" style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{t.body}</p>
              </div>
            ))}
          </div>
        )}
    </>
  );
}
