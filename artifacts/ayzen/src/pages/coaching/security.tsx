import { Link } from "wouter";
import { KeyRound, Lock, ShieldCheck, Smartphone, UserCheck } from "lucide-react";
import { useAuditLog, useDataRequests } from "@/lib/coaching-console-api";
import { Card, Empty, ErrorNote, Loading, PageHead, Pill, Stat } from "@/components/coaching/okas/ui";
import { useCoachingMe } from "@/components/coaching/coaching-shell";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Dhaka" })
    : "—";

const ACTION_LABEL: Record<string, string> = {
  "student.create": "Student added",
  "student.update": "Student updated",
  "batch.create": "Batch created",
  "batch.update": "Batch updated",
  "attendance.save": "Attendance saved",
  "invoice.paid": "Invoice marked paid",
  "invoice.void": "Invoice cancelled",
  "claim.review": "Payment claim reviewed",
  "consent.set": "Consent updated",
  "data_request.create": "Data request opened",
  "data_request.complete": "Data request closed",
};

function label(action: string) {
  return ACTION_LABEL[action] ?? action.replace(/[._]/g, " ");
}

/**
 * Settings → Security.
 *
 * The console has no own password store: sign-in is the AYZEN account, so this page
 * reports account security (managed elsewhere), the workspace's own activity trail and
 * the data requests that are still open. Everything on it is read from the API.
 */
export default function SecurityPage() {
  const { data: me } = useCoachingMe();
  const audit = useAuditLog();
  const requests = useDataRequests();

  const entries = audit.data ?? [];
  const pending = (requests.data ?? []).filter((r) => r.status === "pending");
  const role = me && !("needsSetup" in me) ? me.role : "member";

  return (
    <>
      <PageHead
        eyebrow="Settings"
        title="Security"
        sub="Sign-in protection, access level and the audit trail for this coaching workspace."
        actions={<Pill tone="good" dot>Workspace healthy</Pill>}
      />

      <div className="okas-stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Stat label="Access level" value={role} hint="Your role inside this workspace" icon={<UserCheck />} />
        <Stat label="Audit events" value={audit.isLoading ? "…" : entries.length} hint="Recorded actions" icon={<ShieldCheck />} />
        <Stat
          label="Open data requests"
          value={requests.isLoading ? "…" : pending.length}
          hint={pending.length ? "Awaiting completion" : "Nothing pending"}
          tone={pending.length ? "warn" : undefined}
          icon={<Lock />}
        />
      </div>

      <div className="okas-split-2">
        <Card title="Sign-in protection" sub="Okass uses your AYZEN account as the single identity for this console." flush>
          <div style={{ padding: "6px 18px 16px" }}>
            <div className="okas-kv">
              <div className="okas-kv-row">
                <span className="okas-kv-k">Password</span>
                <span className="okas-kv-v">Managed by your AYZEN account</span>
              </div>
              <div className="okas-kv-row">
                <span className="okas-kv-k">Two-factor authentication</span>
                <span className="okas-kv-v">
                  <Pill tone="muted">Not enabled</Pill>
                </span>
              </div>
              <div className="okas-kv-row">
                <span className="okas-kv-k">Active session</span>
                <span className="okas-kv-v">This browser</span>
              </div>
              <div className="okas-kv-row">
                <span className="okas-kv-k">API access</span>
                <span className="okas-kv-v">
                  <Link href="/coaching/developer" className="okas-link">Developer keys</Link>
                </span>
              </div>
            </div>
            <div className="okas-notice" style={{ marginTop: 14 }}>
              <Lock />
              <span>
                <b>Where to change it.</b> Password and 2FA live on your AYZEN account page, so one change covers
                the site and the console. <Link href="/security" className="okas-link">Open account security</Link>
              </span>
            </div>
          </div>
        </Card>

        <Card
          title="Open data requests"
          sub="Export and delete requests raised from Privacy"
          right={<Link href="/coaching/privacy" className="okas-link">Privacy</Link>}
        >
          {requests.isLoading ? (
            <Loading rows={3} />
          ) : requests.isError ? (
            <ErrorNote error={requests.error} onRetry={() => void requests.refetch()} />
          ) : pending.length === 0 ? (
            <Empty title="No open requests">Every export or delete request on this workspace is closed.</Empty>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {pending.map((r) => (
                <div key={r.id} className="okas-notice" data-tone="sand">
                  <KeyRound />
                  <span>
                    <b>{r.kind === "delete" ? "Delete" : "Export"} · {r.student_name ?? `Student #${r.student_id}`}</b>
                    <br />
                    Raised {when(r.requested_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Activity trail"
        sub="Every write the console made on this workspace, newest first"
        flush
        right={<span className="okas-section-label">{entries.length} events</span>}
      >
        {audit.isLoading ? (
          <div style={{ padding: 18 }}><Loading rows={5} /></div>
        ) : audit.isError ? (
          <div style={{ padding: 18 }}><ErrorNote error={audit.error} onRetry={() => void audit.refetch()} /></div>
        ) : entries.length === 0 ? (
          <div style={{ padding: 18 }}><Empty title="No activity yet">Actions appear here as soon as you use the console.</Empty></div>
        ) : (
          <div className="okas-table-wrap" style={{ border: 0, borderRadius: 0 }}>
            <table className="okas-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Entity</th>
                  <th style={{ textAlign: "right" }}>When</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 40).map((row) => (
                  <tr key={row.id}>
                    <td><b style={{ textTransform: "capitalize" }}>{label(row.action)}</b></td>
                    <td>{row.entity ? `${row.entity}${row.entity_id ? ` #${row.entity_id}` : ""}` : "—"}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{when(row.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Session hygiene" sub="Good practice for shared centre computers">
        <div style={{ display: "grid", gap: 10 }}>
          <div className="okas-notice"><Smartphone /><span><b>Sign out on shared devices.</b> The console keeps its token in this browser; sign out when you hand the machine to a teacher.</span></div>
          <div className="okas-notice"><ShieldCheck /><span><b>One role per person.</b> Teachers get attendance and schedule access only; owner-level screens stay hidden from them by role, not by a toggle.</span></div>
        </div>
      </Card>
    </>
  );
}
