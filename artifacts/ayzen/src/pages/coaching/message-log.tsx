import { useState } from "react";
import { useMessages, useRetryMessage, useRunMessageSweep } from "@/lib/coaching-extras-api";

/** Phase 5 — the WhatsApp log: what was sent, what failed, and the one-click retry. */

const statusTone: Record<string, string> = {
  sent: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  queued: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  failed: "bg-red-500/15 text-red-700 dark:text-red-400",
  skipped: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
};

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" }) : "—";

export default function MessageLog() {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const messages = useMessages({ status, q });
  const retry = useRetryMessage();
  const run = useRunMessageSweep();

  const data = messages.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {["all", "queued", "sent", "failed", "skipped"].map((s) => (
          <button
            key={s}
            onClick={() => setStatus(s)}
            className={`rounded-md px-2 py-1 text-sm capitalize ${status === s ? "bg-primary text-primary-foreground" : "border hover:bg-muted"}`}
          >
            {s}
          </button>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search student or text…"
          className="ml-auto w-full max-w-xs rounded-md border bg-background px-2 py-1.5 text-sm"
        />
      </div>

      {data && (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{data.counts.total ?? data.messages.length} shown</span>
          <span>·</span>
          <span>{data.workspace.queued ?? 0} queued</span>
          <span>{data.workspace.sent ?? 0} sent</span>
          <span>{data.workspace.failed ?? 0} failed</span>
          {data.whatsapp === "not_configured" && (
            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-400">
              WhatsApp is not configured, so messages stay queued
            </span>
          )}
          <button
            onClick={() => void run.mutateAsync()}
            disabled={run.isPending || data.whatsapp === "not_configured"}
            className="ml-auto rounded-md border px-2 py-1 text-sm hover:bg-muted disabled:opacity-50"
            title="Runs one outbox sweep now"
          >
            {run.isPending ? "Sending…" : "Send now"}
          </button>
        </div>
      )}

      {run.isError && <p className="text-sm text-red-600">{(run.error as Error).message}</p>}
      {retry.isError && <p className="text-sm text-red-600">{(retry.error as Error).message}</p>}

      {messages.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading log…</p>
      ) : messages.isError ? (
        <p className="text-sm text-red-600">{(messages.error as Error).message}</p>
      ) : !data || data.messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing here yet. Messages appear as invoices, absences and results are recorded.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {data.messages.map((m) => (
            <li key={m.id} className="space-y-1.5 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium capitalize ${statusTone[m.status] ?? "bg-muted"}`}>{m.status}</span>
                <span className="text-sm font-medium">{m.studentName ?? "Unknown student"}</span>
                <span className="text-xs text-muted-foreground">{m.template} · {m.channel} · {m.toPhone ?? "no number"}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {m.status === "sent" ? when(m.sentAt) : when(m.createdAt)}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{m.body || "(no body)"}</p>
              {(m.lastError || m.attempts > 0) && (
                <p className="text-xs text-red-600">
                  {m.attempts} attempt{m.attempts === 1 ? "" : "s"}
                  {m.lastError ? ` · ${m.lastError}` : ""}
                </p>
              )}
              {(m.status === "failed" || m.status === "skipped") && (
                <button
                  onClick={() => void retry.mutateAsync(m.id)}
                  disabled={retry.isPending}
                  className="rounded-md border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
                >
                  Retry
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
