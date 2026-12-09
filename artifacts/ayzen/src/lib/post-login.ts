/**
 * post-login.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * One place that decides where a signed-in account lands, and whether the
 * module (subdomain) scope guard is allowed to bounce a platform admin off
 * their own admin pages.
 *
 * Why this file exists
 * ────────────────────
 * Two separate bugs used to make a platform admin sign in and end up on
 * `/coaching` instead of `/admin`:
 *
 *  1. `pages/login.tsx`'s `redirectAfterLogin()` only special-cased
 *     `role === "admin"`. A `dev` account (which the admin area accepts
 *     everywhere else — ROLE_HOSTS lists `["admin", "dev"]`, `useAuth`
 *     exposes `isDev`, route guards accept `isAdmin || isDev`) fell through
 *     to `setLocation("/dashboard")`.
 *
 *  2. `App.tsx`'s `ProtectedRoute` then ran the AYZEN Workspace subdomain
 *     scope guard (`isPathInSubdomainScope`) — on a module host (e.g. the
 *     Okass subdomain) anything outside that module's route prefixes bounces
 *     to `subdomainApp.homePath`, which for Okass is `/coaching`. So even an
 *     `admin` that had correctly been sent to `/admin/dashboard` was
 *     immediately thrown back to `/coaching`. `/admin` is never inside a
 *     module's `routePrefixes`, so this hit every admin, every time, on every
 *     module host.
 *
 * The platform `/admin/*` area is horizontally scoped (it belongs to the
 * platform, not to any one module), so for platform admins it must win over
 * the per-module scope guard. This module has no React/window dependency so
 * it can be unit-tested with `node --test`.
 *
 * SECURITY NOTE: this file is UX routing only. It is NOT the authorization
 * boundary. The `/admin/*` pages are still wrapped in `ProtectedRoute`
 * (`adminOnly`/`allowedRoles`), and every `/api/admin/*` endpoint re-checks
 * the role server-side after verifying the session token
 * (`middlewares/auth.ts`'s `requireAdmin` / `requireDev` / `requireRoles`, or
 * an inline verified `req.user.role` check). Nothing here can grant access.
 */

/** The platform admin area's home. */
export const ADMIN_HOME = "/admin/dashboard";

/** Roles that own the platform `/admin/*` area. Mirrors ROLE_HOSTS[0].roles. */
export function isPlatformAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "dev";
}

/** True for `/admin` and everything under it (never `/administrator`). */
export function isAdminAreaPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const p = path.split("?")[0].split("#")[0];
  return p === "/admin" || p.startsWith("/admin/");
}

/**
 * Where a freshly signed-in account should land.
 * Admins/devs always go to the admin area — never to a module home such as
 * `/coaching`, which is what a `null`/`/dashboard` result used to decay into
 * on a module host.
 */
export function resolvePostLoginPath(role: string | null | undefined): string {
  if (isPlatformAdminRole(role)) return ADMIN_HOME;
  if (role === "moderator") return "/dashboard";
  if (role === "team_leader") return "/teams";
  return "/dashboard";
}

/**
 * True when a platform admin is on an `/admin/*` path, which exempts them from
 * the module subdomain scope guard in `App.tsx` (see this file's header).
 */
export function defeatsModuleScope(path: string | null | undefined, role: string | null | undefined): boolean {
  return isPlatformAdminRole(role) && isAdminAreaPath(path);
}

/**
 * Where to send an account that asked for a page it may not have.
 * A non-admin hitting an admin-only page goes to their own home, never to the
 * admin area and never into a redirect loop back to the same guarded path.
 */
export function resolveDeniedPath(role: string | null | undefined): string {
  if (isPlatformAdminRole(role)) return ADMIN_HOME;
  if (role === "moderator") return "/dashboard";
  if (role === "team_leader") return "/teams";
  return "/home";
}
