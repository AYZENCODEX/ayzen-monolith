import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useConsoleSummary } from "@/lib/coaching-extras-api";

/** One hierarchy for money: every payments page is a tab of the same frame. */
const TABS: { path: string; label: string }[] = [
  { path: "/coaching/payments", label: "Overview" },
  { path: "/coaching/payments/record", label: "Receive" },
  { path: "/coaching/payments/invoices", label: "Invoices" },
  { path: "/coaching/payments/due", label: "Alerts" },
  { path: "/coaching/payments/verify", label: "Requests" },
  { path: "/coaching/payments/history", label: "History" },
  { path: "/coaching/payments/revenue", label: "Revenue" },
  { path: "/coaching/payments/discounts", label: "Discounts" },
  { path: "/coaching/payments/expenses", label: "Expenses" },
];

export function PaymentsFrame({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const { data } = useConsoleSummary(14, true);
  const badge: Record<string, number> = {
    "/coaching/payments/due": data?.money.overdueCount ?? 0,
    "/coaching/payments/verify": data?.money.pendingClaims ?? 0,
  };
  return (
    <>
      <nav className="okas-steps" aria-label="Payments sections" style={{ marginBottom: 16 }}>
        {TABS.map((t) => {
          const on = location === t.path || (t.path === "/coaching/payments" && location === "/coaching/batches/payment");
          const n = badge[t.path] ?? 0;
          return (
            <Link key={t.path} href={t.path} className="okas-step" aria-selected={on} aria-current={on ? "page" : undefined}>
              {t.label}
              {n > 0 && <span className="okas-badge" data-tone={t.path.endsWith("due") ? "danger" : "warn"}>{n > 99 ? "99+" : n}</span>}
            </Link>
          );
        })}
      </nav>
      {children}
    </>
  );
}
