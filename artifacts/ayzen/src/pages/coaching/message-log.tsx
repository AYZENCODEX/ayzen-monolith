import { useState } from "react";
import { useMessages, useRetryMessage, useRunMessageSweep } from "@/lib/coaching-extras-api";
import { Av, Empty, ErrorNote, Loading, PageHead, Pill } from "@/components/coaching/okas/ui";
import { Text } from "@/components/coaching/okas/form";

/** Phase 5 — the WhatsApp log: what was sent, what failed, and the one-click retry. */

const TONE: Record<string, "good" | "info" | "danger" | "warn" | "muted"> = {
  sent: "good", queued: "info", failed: "danger", skipped: "warn",
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }) : "—";

const FILTERS = ["all", "queued", "sent", "failed", "skipped"];

export default function MessageLog() {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const messages = useMessages({ status, q });
  const retry = useRetryMessage();
  const run = useRunMessageSweep();

  const data = messages.data;

  return (
    <>
      <PageHead
        eyebrow="Alerts"
        title="Message log"
        sub="Every WhatsApp alert, its state, and a retry when one fails."
        actions={<button className="okas-btn" data-variant="primary" onClick={() => void run.mutateAsync()}
          disabled={run.isPending || data?.whatsapp === "not_configured"}>{run.isPending ? "Sending..." : "Send now"}</button>}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="okas-toolbar">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {FILTERS.map((s) => (
              <button key={s} type="button" aria-pressed={status === s} className="okas-btn" data-size="sm"
                data-variant={status === s ? "primary" : "ghost"} style={{ textTransform: "capitalize" }}
                onClick={() => setStatus(s)}>{s}</button>
            ))}
          </div>
          <div className="okas-search" style={{ flex: 1, minWidth: 160 }}>
            <Text id="msg-q" ariaLabel="Search messages" value={q} onChange={setQ} placeholder="Search student or text" />
          </div>
        </div>

        {data && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <Pill tone="muted">{data.counts.total ?? data.messages.length} shown</Pill>
            <Pill tone="info">{data.workspace.queued ?? 0} queued</Pill>
            <Pill tone="good">{data.workspace.sent ?? 0} sent</Pill>
            <Pill tone="danger">{data.workspace.failed ?? 0} failed</Pill>
            {data.whatsapp === "not_configured" && <Pill tone="warn" dot>WhatsApp not configured, messages stay queued</Pill>}
          </div>
        )}

        {run.isError && <ErrorNote>{(run.error as Error).message}</ErrorNote>}
        {retry.isError && <ErrorNote>{(retry.error as Error).message}</ErrorNote>}

        {messages.isLoading ? <Loading rows={4} />
          : messages.isError ? <ErrorNote>{(messages.error as Error).message}</ErrorNote>
          : !data || data.messages.length === 0 ? (
            <Empty title="Nothing here yet">Messages appear as invoices, absences and results are recorded.</Empty>
          ) : (
            <div className="okas-card" data-flush="true">
              {data.messages.map((m) => (
                <div key={m.id} className="okas-row" style={{ alignItems: "flex-start", gap: 12 }}>
                  <Av name={m.studentName ?? "?"} id={m.id} />
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      <Pill tone={TONE[m.status] ?? "muted"} dot>{m.status}</Pill>
                      <span style={{ fontWeight: 550 }}>{m.studentName ?? "Unknown student"}</span>
                      <span className="okas-hint">{m.template} · {m.channel} · {m.toPhone ?? "no number"}</span>
                      <span className="okas-hint" style={{ marginLeft: "auto" }}>{m.status === "sent" ? when(m.sentAt) : when(m.createdAt)}</span>
                    </div>
                    <p className="okas-hint" style={{ color: "var(--ok-text-2)" }}>{m.body || "(no body)"}</p>
                    {(m.lastError || m.attempts > 0) && (
                      <p className="okas-err">{m.attempts} attempt{m.attempts === 1 ? "" : "s"}{m.lastError ? ` · ${m.lastError}` : ""}</p>
                    )}
                    {(m.status === "failed" || m.status === "skipped") && (
                      <button onClick={() => void retry.mutateAsync(m.id)} disabled={retry.isPending}
                        className="okas-btn" data-size="sm" data-variant="ghost" style={{ alignSelf: "flex-start" }}>Retry</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>
    </>
  );
}
