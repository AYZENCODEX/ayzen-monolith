import { Link, useSearch } from "wouter";
import { useConsoleSummary } from "@/lib/coaching-extras-api";
import { useCoachingMe } from "@/components/coaching/coaching-shell";
import { can } from "@ayzen/coaching-core";
import DueList from "./due-list";
import VerifyRequests from "./verify-requests";
import Requests from "./requests";

/** One place for everything waiting on the owner: overdue fees, absence/backup requests, cash claims to verify. */
const TABS = [
  { key: "alerts", label: "Alerts", permission: "payments.view" },
  { key: "requests", label: "Requests", permission: "requests.view" },
  { key: "verify", label: "Payment verify", permission: "payments.verify" },
] as const;

export default function Inbox() {
  const search = useSearch();
  const me = useCoachingMe().data;
  const role = me && "role" in me ? me.role : null;
  const { data } = useConsoleSummary(14, true);
  const allowed = TABS.filter((t) => !!role && can(role, t.permission));
  const q = new URLSearchParams(search).get("tab");
  const tab = allowed.find((t) => t.key === q) ?? allowed[0];
  if (!tab) return <p className="text-sm text-muted-foreground">Nothing to review for your role.</p>;
  const badge: Record<string, number> = { alerts: data?.money.overdueCount ?? 0, verify: data?.money.pendingClaims ?? 0 };
  return (
    <>
      <nav className="okas-steps" role="tablist" aria-label="Inbox sections" style={{ marginBottom: 16 }}>
        {allowed.map((t) => (
          <Link key={t.key} href={`/coaching/inbox?tab=${t.key}`} className="okas-step" role="tab" aria-selected={tab.key === t.key}>
            {t.label}
            {(badge[t.key] ?? 0) > 0 && <span className="okas-badge" data-tone={t.key === "alerts" ? "danger" : "warn"}>{badge[t.key]}</span>}
          </Link>
        ))}
      </nav>
      {tab.key === "alerts" && <DueList />}
      {tab.key === "requests" && <Requests />}
      {tab.key === "verify" && <VerifyRequests />}
    </>
  );
}
