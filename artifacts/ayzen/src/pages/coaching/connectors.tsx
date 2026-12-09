import { Link } from "wouter";
import { MessageCircle, Plug, ReceiptText, Send, Wallet } from "lucide-react";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
import { usePaymentsOverview } from "@/lib/coaching-payments-api";
import { Card, PageHead, Pill, Stat } from "@/components/coaching/okas/ui";

/**
 * Settings → Connector.
 *
 * What is actually wired today: WhatsApp goes out as click-to-chat from the centre's own
 * number, and fees are collected offline (bKash/Nagad/cash) then marked paid in the console.
 * There is no messaging provider or payment gateway in the API, so nothing here pretends
 * to be connected; each connector states its real delivery path and its real numbers.
 */
export default function ConnectorPage() {
  const { data: summary } = useConsoleSummary(30);
  const { data: overview } = usePaymentsOverview(null);

  const sent = summary?.messages.sentLast7Days ?? 0;
  const failed = summary?.messages.failed ?? 0;
  const queued = summary?.messages.queued ?? 0;
  const collected = overview?.totals.paid ?? 0;
  const claims = overview?.pendingClaims ?? 0;

  return (
    <>
      <PageHead
        eyebrow="Settings"
        title="Connector"
        sub="How messages leave the console and how money comes in. Each card shows the real delivery path, not a placeholder."
        actions={<Pill tone="good" dot>Click-to-chat active</Pill>}
      />

      <div className="okas-stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <Stat label="Messages sent" value={sent} hint="WhatsApp, last 7 days" icon={<Send />} />
        <Stat label="Failed sends" value={failed} hint={queued ? `${queued} still queued` : "Queue is clear"} tone={failed ? "danger" : undefined} icon={<MessageCircle />} />
        <Stat label="Collected" value={`৳${collected.toLocaleString("en-US")}`} hint="This billing period" tone="accent" icon={<Wallet />} />
        <Stat label="Pending claims" value={claims} hint="Guardian payment claims" tone={claims ? "warn" : undefined} icon={<ReceiptText />} />
      </div>

      <div className="okas-split-2">
        <Card title="Channels" sub="Connected by default, nothing to authorise" flush>
          <div style={{ padding: "4px 18px 16px" }}>
            <ConnectorRow
              icon={<MessageCircle />}
              name="WhatsApp"
              detail="Opens wa.me from the centre's own number with the message pre-filled. You press send in WhatsApp; the console logs the attempt."
              status={<Pill tone="good">Active</Pill>}
              action={<Link href="/coaching/messages" className="okas-btn" data-size="sm">Message log</Link>}
            />
            <ConnectorRow
              icon={<ReceiptText />}
              name="Fee collection"
              detail="bKash, Nagad or cash collected directly, then marked paid here. Guardians can also claim a transfer, which you approve from Requests."
              status={<Pill tone="good">Active</Pill>}
              action={<Link href="/coaching/payments/verify" className="okas-btn" data-size="sm">Review claims</Link>}
            />
            <ConnectorRow
              icon={<Send />}
              name="SMS gateway"
              detail="Not wired. No SMS provider is configured on this workspace, so SMS-only guardians get a phone call instead."
              status={<Pill tone="muted">Not available</Pill>}
              action={<button type="button" className="okas-btn" data-size="sm" disabled>Connect</button>}
            />
            <ConnectorRow
              icon={<Wallet />}
              name="Online payment gateway"
              detail="Not wired. There is no automatic card or wallet checkout; the offline flow above is the supported path."
              status={<Pill tone="muted">Not available</Pill>}
              action={<button type="button" className="okas-btn" data-size="sm" disabled>Connect</button>}
            />
          </div>
        </Card>

        <Card title="Delivery health" sub="Last 7 days of outbound messages">
          <div className="okas-kv">
            <div className="okas-kv-row"><span className="okas-kv-k">Sent</span><span className="okas-kv-v">{sent}</span></div>
            <div className="okas-kv-row"><span className="okas-kv-k">Queued</span><span className="okas-kv-v">{queued}</span></div>
            <div className="okas-kv-row"><span className="okas-kv-k">Failed</span><span className="okas-kv-v">{failed}</span></div>
            <div className="okas-kv-row"><span className="okas-kv-k">Skipped (no consent)</span><span className="okas-kv-v">{summary?.messages.skipped ?? 0}</span></div>
          </div>
          <div className="okas-notice" style={{ marginTop: 14 }}>
            <Plug />
            <span>
              <b>Consent first.</b> Guardian opt-outs are honoured before any message leaves. Manage who is opted in
              from Privacy. <Link href="/coaching/privacy" className="okas-link">Open privacy</Link>
            </span>
          </div>
        </Card>
      </div>

      <Card title="What a connector would change" sub="Stated plainly so nobody expects automation that is not there">
        <div style={{ display: "grid", gap: 10 }}>
          <div className="okas-notice" data-tone="sand">
            <MessageCircle />
            <span><b>Today:</b> every reminder is a tap in WhatsApp, sent from your number. That is why the message log matters, it is the only record of what went out.</span>
          </div>
          <div className="okas-notice">
            <ReceiptText />
            <span><b>Later:</b> an SMS gateway would send without the tap; a payment gateway would mark invoices paid without the claim step. Neither is enabled on this workspace.</span>
          </div>
        </div>
      </Card>
    </>
  );
}

function ConnectorRow({
  icon, name, detail, status, action,
}: { icon: React.ReactNode; name: string; detail: string; status: React.ReactNode; action: React.ReactNode }) {
  return (
    <div className="okas-listrow" style={{ padding: "14px 0", alignItems: "flex-start" }}>
      <span
        style={{
          width: 32, height: 32, borderRadius: 10, display: "grid", placeItems: "center",
          background: "var(--ok-panel-3)", border: "1px solid var(--ok-line)", color: "var(--ok-forest)", flex: "0 0 auto",
        }}
      >
        {icon}
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="okas-list-title">{name}</span>
          {status}
        </div>
        <div className="okas-list-sub" style={{ lineHeight: 1.5 }}>{detail}</div>
      </div>
      <div style={{ flex: "0 0 auto" }}>{action}</div>
    </div>
  );
}
