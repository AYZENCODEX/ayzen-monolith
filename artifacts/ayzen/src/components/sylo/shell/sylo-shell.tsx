/**
 * SyloShell — the app frame for every /vault route: brand rail with the
 * hierarchical tree, top bar with breadcrumb + search. Below 900px the rail
 * becomes a left drawer opened by a 3-bar button at the top-left corner. Pages render inside `.page`. Styling lives in styles/sylo-ui.css
 * and is scoped under `.sx`, so nothing here leaks to the rest of the app.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { getCurrentSubdomainApp, getModuleForPath, moduleUrl, centralUrl } from "@/lib/subdomain-app";
import { GlobalSearch } from "@/components/global-search";
import { NAV, activeLeaf, type Tone } from "./nav";
import { InSylo } from "./context";
import "@/styles/sylo-ui.css";

const COL: Record<Tone, string> = {
  brass: "var(--brass)", patina: "var(--patina)", copper: "var(--copper)",
  slate: "var(--slate)", moss: "var(--moss)", rose: "var(--rose)",
};

/**
 * Resolve a nav href. Inside a module host, a page owned by another module
 * (Zynth, Fyra…) or by the central app (credits, subscription) needs a full
 * navigation — the scope guard would bounce a client-side one back to /vault.
 */
function resolve(path: string): { href: string; external: boolean } {
  const current = getCurrentSubdomainApp();
  if (!current) return { href: path, external: false };
  const owner = getModuleForPath(path);
  if (owner === current.id) return { href: path, external: false };
  return { href: owner ? moduleUrl(owner, path) : centralUrl(path), external: true };
}

function NavLink({ to, className, style, children, onClick, ...aria }: { to: string; className?: string; style?: React.CSSProperties; children: ReactNode; onClick?: (e: React.MouseEvent) => void; "aria-expanded"?: boolean }) {
  const r = resolve(to);
  return r.external
    ? <a href={r.href} className={className} style={style} onClick={onClick} {...aria}>{children}</a>
    : <Link href={r.href} className={className} style={style} onClick={onClick} {...aria}>{children}</Link>;
}

function crumbsFor(path: string): string[] {
  const { group, leaf } = activeLeaf(path);
  const out = ["Sylo"];
  if (group && group.key !== "console") out.push(group.label);
  if (leaf) out.push(leaf.label);
  return out;
}

export function SyloShell({ children }: { children: ReactNode }) {
  const [path] = useLocation();
  const { user, logout, accounts, switchAccount, removeAccount } = useAuth() as any;
  const { group, leaf } = activeLeaf(path);
  const tone: Tone = leaf?.tone ?? group?.tone ?? "brass";
  const crumbs = crumbsFor(path);
  const initials = (user?.username ?? "SY").slice(0, 2).toUpperCase();
  const [menu, setMenu] = useState(false);
  // Nav groups: all closed by default; the active group opens itself. Choice is remembered.
  const [openGroups, setOpenGroups] = useState<string[]>(() => {
    try { const v = JSON.parse(localStorage.getItem("sylo.groups") ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
  });
  const toggleGroup = (key: string) => setOpenGroups((cur) => {
    const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
    try { localStorage.setItem("sylo.groups", JSON.stringify(next)); } catch { /* storage blocked */ }
    return next;
  });
  const isOpen = (key: string) => openGroups.includes(key);
  // Landing on a page opens its own group once; the person can still collapse it afterwards.
  const activeKey = group?.key;
  useEffect(() => { if (activeKey) setOpenGroups((cur) => (cur.includes(activeKey) ? cur : [...cur, activeKey])); }, [activeKey]);
  const [acct, setAcct] = useState(false);
  // Desktop rail: collapsed by default, remembered per browser.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try { return localStorage.getItem("sylo.rail") !== "open"; } catch { return true; }
  });
  const toggleRail = () => setCollapsed((v) => {
    const next = !v;
    try { localStorage.setItem("sylo.rail", next ? "collapsed" : "open"); } catch { /* storage blocked */ }
    return next;
  });
  // Group head with children: never navigates. On the icon-only rail it first expands the rail so the
  // hierarchy is actually visible, and keeps the group open instead of toggling it shut.
  const onHead = (key: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    if (collapsed) {
      setCollapsed(false);
      try { localStorage.setItem("sylo.rail", "open"); } catch { /* storage blocked */ }
      setOpenGroups((cur) => (cur.includes(key) ? cur : [...cur, key]));
      return;
    }
    toggleGroup(key);
  };
  useEffect(() => {
    if (!acct) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setAcct(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [acct]);
  useEffect(() => setAcct(false), [path]);
  useEffect(() => {
    document.body.classList.add("sx-portal");
    return () => document.body.classList.remove("sx-portal");
  }, []);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);

  const railBody = (
    <>
        <div className="brand"><i /><b>SYLO</b><button type="button" className="railtog" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={toggleRail}>{collapsed ? "›" : "‹"}</button></div>
        <div className="ws">
          <div>{user?.username ?? "Workspace"}<small>VAULT · PRIVATE</small></div>
          <span className="mono" style={{ color: "var(--di)" }}>⌄</span>
        </div>
        <nav className="nav">
          {NAV.map((g) => (
            <div key={g.key}>
              <NavLink to={g.href} className={group?.key === g.key && !leaf && !g.kids ? "on" : ""} style={{ ["--c" as string]: COL[g.tone] }}
                aria-expanded={g.kids ? isOpen(g.key) : undefined}
                // A group head with children only opens/closes — it never navigates (icon-only rail still navigates).
                onClick={g.kids ? onHead(g.key) : undefined}>
                <span className="d" /><b className="ini" aria-hidden>{g.label[0]}</b><span className="lb">{g.label}</span>
                {g.kids ? <em className="chev" aria-hidden>{isOpen(g.key) ? "⌃" : "⌄"}</em> : g.key === "zynth" ? <em>AI</em> : null}
              </NavLink>
              {g.kids && isOpen(g.key) && (
                <div className="subnav">
                  {g.kids.map((k) => (
                    <div key={k.key}>
                      <NavLink to={k.href} className={leaf?.key === k.key || (k.match.length === 0 && group?.key === g.key && !leaf) ? "on" : ""} style={{ ["--c" as string]: COL[k.tone ?? g.tone] }}>
                        <span className="lb">{k.label}</span><em />
                      </NavLink>
                      {k.kids && (
                        <div className="subnav sub2">
                          {k.kids.map((c) => (
                            <NavLink key={c.key} to={c.href} className={leaf?.key === c.key ? "on" : ""} style={{ ["--c" as string]: COL[c.tone ?? k.tone ?? g.tone] }}>
                              <span className="lb">{c.label}</span><em />
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="lock"><p>Vault unlocked</p><small>Protected by your vault PIN</small></div>
    </>
  );

  return (
    <div className={`sx t-${tone}${collapsed ? " col" : ""}`}>
      <aside className="rail" aria-label="Sylo navigation">
        {railBody}
      </aside>
      <div className={`drawer-scrim${menu ? " open" : ""}`} onClick={() => setMenu(false)} aria-hidden="true" />
      <aside className={`rail drawer${menu ? " open" : ""}`} aria-label="Sylo menu" aria-hidden={!menu}>
        {railBody}
      </aside>

      <div className="main">
        <div className="top">
          <button type="button" className="menu-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}><i /><i /><i /></button>
          <div className="crumb">
            {crumbs.map((c, i) => i === crumbs.length - 1
              ? <b key={i}>{c}</b>
              : <span key={i} style={{ display: "contents" }}><span>{c}</span><span>/</span></span>)}
          </div>
          <div className="search" role="search"><GlobalSearch isAdmin={user?.role === "admin"} /></div>
          <button type="button" className="av" aria-label="Account menu" aria-haspopup="dialog" aria-expanded={acct} onClick={() => setAcct(true)}>{initials}</button>
        </div>
        {acct && (
          <>
            <div className="scrim" onClick={() => setAcct(false)} aria-hidden="true" />
            <div className="sheet" role="dialog" aria-modal="true" aria-label="Account">
              <div className="mhead" style={{ margin: "10px 0 6px" }}>
                <span className="mico" style={{ borderRadius: "50%" }}>{initials}</span>
                <div className="g"><h1 style={{ fontSize: 20 }}>{user?.username ?? "Account"}</h1><div className="mmeta">{user?.email}</div></div>
              </div>
              <div className="agrp">
                <NavLink to="/vault/profile" className="arow"><span className="g"><b>Profile</b><small>Name, avatar, password, security</small></span><em>›</em></NavLink>
                <NavLink to="/vault/settings" className="arow"><span className="g"><b>Settings</b><small>Vault, Telegram, connectors</small></span><em>›</em></NavLink>
                {user?.role === "admin" && <NavLink to="/admin/vault/portal" className="arow"><span className="g"><b>Admin portal</b><small>Orders, users, pricing</small></span><em>›</em></NavLink>}
              </div>
              <div className="agrp">
                <div className="agh">Switch account</div>
                {(accounts ?? []).map((a: { id: number; username: string }) => (
                  <div key={a.id} className="arow" style={{ cursor: "default" }}>
                    <button type="button" className="arow" style={{ border: 0, padding: 0, flex: 1 }} onClick={() => { switchAccount(a.id); setAcct(false); window.location.assign("/vault"); }}>
                      <span className="g"><b>{a.username}</b></span><em>Switch</em>
                    </button>
                    <button type="button" className="cpy" aria-label={`Forget ${a.username}`} onClick={() => removeAccount?.(a.id)}>Forget</button>
                  </div>
                ))}
                <NavLink to="/login" className="arow"><span className="g"><b>Add another account</b></span><em>›</em></NavLink>
              </div>
              <div className="agrp">
                <button type="button" className="arow danger" onClick={() => { setAcct(false); logout(); }}><span className="g"><b>Log out</b><small>Other saved accounts stay available</small></span></button>
              </div>
              <button type="button" className="btn g" style={{ width: "100%", marginTop: 10 }} onClick={() => setAcct(false)}>Close</button>
            </div>
          </>
        )}
        <div className="page"><InSylo.Provider value={true}>{children}</InSylo.Provider></div>
      </div>
    </div>
  );
}
