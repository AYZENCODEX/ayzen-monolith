import { useState } from "react";
import { Link } from "wouter";
import { Copy, KeyRound, PlugZap, Terminal } from "lucide-react";
import { getApiBase } from "@/lib/api-base";
import { Card, PageHead, Pill } from "@/components/coaching/okas/ui";
import { useCoachingMe } from "@/components/coaching/coaching-shell";

/**
 * Settings → Developer Key.
 *
 * The demo shows a key table with create/revoke actions. The API has no key issuer yet,
 * so this page states that plainly and gives the parts that are real today: the base URL,
 * the bearer auth the console itself uses, and a copy-ready example. No fake keys.
 */
export default function DeveloperKeyPage() {
  const { data: me } = useCoachingMe();
  const [copied, setCopied] = useState<string | null>(null);
  const base = getApiBase();
  const root = `${base || window.location.origin}/api/coaching`;
  const workspace = me && !("needsSetup" in me) ? me.workspace.name : "your workspace";

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      window.setTimeout(() => setCopied((c) => (c === id ? null : c)), 1600);
    } catch {
      setCopied(null);
    }
  }

  const curl = `curl "${root}/me" \\\n  -H "Authorization: Bearer <token>"`;

  return (
    <>
      <PageHead
        eyebrow="Settings"
        title="Developer Key"
        sub="Programmatic access to this workspace. Keys are not issued yet; until they are, the console uses your session token."
        actions={<Pill tone="warn" dot>Keys not issued yet</Pill>}
      />

      <div className="okas-notice" data-tone="sand">
        <KeyRound />
        <span>
          <b>No key table on purpose.</b> The coaching API does not have a key issuer yet, so this page will not
          show fake keys or a create button that does nothing. What is real is below: the base URL, the auth header
          and a working example against your own workspace.
        </span>
      </div>

      <div className="okas-split-2">
        <Card title="API endpoint" sub={`Requests for ${workspace} go here`}>
          <div className="okas-field" style={{ marginBottom: 12 }}>
            <span className="okas-label">Base URL</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <code className="okas-mono" style={{ flex: 1 }}>{root}</code>
              <button type="button" className="okas-btn" data-size="sm" onClick={() => void copy(root, "root")}>
                <Copy /> {copied === "root" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
          <div className="okas-field" style={{ marginBottom: 12 }}>
            <span className="okas-label">Authorization</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <code className="okas-mono" style={{ flex: 1 }}>Authorization: Bearer &lt;token&gt;</code>
              <button type="button" className="okas-btn" data-size="sm" onClick={() => void copy("Authorization: Bearer <token>", "auth")}>
                <Copy /> {copied === "auth" ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="okas-hint">
              The console signs every request with the AYZEN session token it already holds. A long-lived key will
              use the same header once issued.
            </p>
          </div>
          <div className="okas-notice">
            <Terminal />
            <span>
              <b>Scoped to one workspace.</b> Whatever token you send, the API only ever answers for the workspace
              that token belongs to. There is no cross-coaching read.
            </span>
          </div>
        </Card>

        <Card title="Try it" sub="Same call the console makes on load" right={<Pill tone="muted">GET</Pill>}>
          <pre className="okas-mono" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{curl}</pre>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button type="button" className="okas-btn" data-size="sm" onClick={() => void copy(curl, "curl")}>
              <Copy /> {copied === "curl" ? "Copied" : "Copy command"}
            </button>
            <Link href="/coaching/privacy" className="okas-btn" data-size="sm" data-variant="ghost">Data access</Link>
          </div>
          <p className="okas-hint" style={{ marginTop: 10 }}>
            The response is your workspace, your role and the nav the console is allowed to render.
          </p>
        </Card>
      </div>

      <Card title="Planned keys" sub="Shown so the shape is agreed before the issuer ships">
        <div className="okas-table-wrap" style={{ border: 0 }}>
          <table className="okas-table">
            <thead>
              <tr>
                <th>Scope</th>
                <th>What a key could do</th>
                <th style={{ textAlign: "right" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><b>read</b></td>
                <td>Batches, students, attendance, invoices</td>
                <td style={{ textAlign: "right" }}><Pill tone="muted">Not issued</Pill></td>
              </tr>
              <tr>
                <td><b>write</b></td>
                <td>Mark attendance, record payments, add notes</td>
                <td style={{ textAlign: "right" }}><Pill tone="muted">Not issued</Pill></td>
              </tr>
              <tr>
                <td><b>webhook</b></td>
                <td>Push fee and attendance events to your own endpoint</td>
                <td style={{ textAlign: "right" }}><Pill tone="muted">Not issued</Pill></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="okas-notice" style={{ marginTop: 12 }}>
          <PlugZap />
          <span>
            <b>Never share a live token.</b> When keys ship, each one will be revocable on its own and readable
            once. Treat any token pasted into a chat as burned.
          </span>
        </div>
      </Card>
    </>
  );
}
