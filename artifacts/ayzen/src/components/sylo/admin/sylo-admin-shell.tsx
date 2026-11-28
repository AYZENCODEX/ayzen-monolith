/**
 * SyloAdminShell — the frame for the Sylo admin portal (/admin/vault/portal/*).
 * Same look as the vault shell (scoped `.sx` styles) but its own navigation, brand and
 * a clear "Admin" marker, so operators never mix it up with the user vault.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import "@/styles/sylo-ui.css";

const BASE = "/admin/vault/portal";
export const ADMIN_NAV: { key: string; label: string; href: string; match: string }[] = [
  { key: "overview", label: "Overview", href: BASE, match: "=" },
  { key: "orders", label: "Orders", href: `${BASE}/orders`, match: `${BASE}/orders` },
  { key: "subs", label: "Subscriptions", href: `${BASE}/subscriptions`, match: `${BASE}/subscriptions` },
  { key: "users", label: "Users & AZN", href: `${BASE}/users`, match: `${BASE}/users` },
  { key: "pricing", label: "Pricing & payment", href: `${BASE}/pricing`, match: `${BASE}/pricing` },
  { key: "fees", label: "Action fees", href: `${BASE}/fees`, match: `${BASE}/fees` },
];

export function SyloAdminShell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  const cur = ADMIN_NAV.find((n) => (n.match === "=" ? path === n.href : path.startsWith(n.match))) ?? ADMIN_NAV[0];
  useEffect(() => { document.body.classList.add("sx-portal"); return () => document.body.classList.remove("sx-portal"); }, []);
  useEffect(() => setMenu(false), [path]);

  const rail = (
    <>
      <div className="brand"><i /><b>SYLO</b></div>
      <div className="ws"><div>Admin portal<small>OPERATORS ONLY</small></div></div>
      <nav className="nav">
        {ADMIN_NAV.map((n) => (
          <div key={n.key}><Link href={n.href} className={cur.key === n.key ? "on" : ""} style={{ ["--c" as string]: "var(--rose)" }}><span className="d" />{n.label}</Link></div>
        ))}
        <div style={{ marginTop: 14 }}><Link href="/vault" style={{ ["--c" as string]: "var(--brass)" }}><span className="d" />Back to vault</Link></div>
      </nav>
      <div className="lock"><p>Signed in as admin</p><small>{user?.username ?? ""}</small></div>
    </>
  );
  return (
    <div className="sx t-rose">
      <aside className="rail" aria-label="Admin navigation">{rail}</aside>
      <div className={`drawer-scrim${menu ? " open" : ""}`} onClick={() => setMenu(false)} aria-hidden="true" />
      <aside className={`rail drawer${menu ? " open" : ""}`} aria-label="Admin menu" aria-hidden={!menu}>{rail}</aside>
      <div className="main">
        <div className="top">
          <button type="button" className="menu-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><i /><i /><i /></button>
          <div className="crumb"><span>Sylo</span><span>/</span><span>Admin</span><span>/</span><b>{cur.label}</b></div>
          <div className="av" aria-label="Account">{(user?.username ?? "AD").slice(0, 2).toUpperCase()}</div>
        </div>
        <div className="page">{children}</div>
      </div>
    </div>
  );
}
