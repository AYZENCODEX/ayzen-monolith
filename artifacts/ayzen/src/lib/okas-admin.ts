// okas-admin.ts - Okass owns `/admin`, but only on the Okass host.
//
// The AYZEN platform admin also lives at /admin/*. That namespace is global:
// the `okas` entry in @ayzen/module-registry deliberately does NOT list /admin
// in routePrefixes, because the registry is host-agnostic and claiming it there
// would (a) make the central host 308 /admin over to the module host when
// SPLIT_REDIRECTS=1, and (b) pull the platform admin out of the okas build
// scope rules. So the split is decided at runtime from the host we serve:
//
//   okass.ayzen.tech/admin   -> Okass admin portal (this module)
//   ayzen.tech/admin         -> AYZEN platform admin (unchanged)
//
// Before this, an admin/dev signing in on the Okass host was sent to
// /admin/dashboard, which rendered the AYZEN platform admin inside the Okass
// domain - the reported "Okass /admin redirects into AYZEN.tech admin" bug.

export const OKAS_MODULE_ID = "okas";

// The Okass admin portal home.
export const OKAS_ADMIN_HOME = "/admin";

export type OkasAdminTab = "overview" | "money" | "support";

const CANONICAL_PATH_BY_TAB: Record<OkasAdminTab, string> = {
  overview: OKAS_ADMIN_HOME,
  money: "/admin/money",
  support: "/admin/support",
};

// Segment -> tab. Unknown segments (a bookmarked platform admin path such as
// /admin/users opened on the Okass host) fall back to the overview tab instead
// of rendering an AYZEN page on the Okass domain.
const TAB_BY_SEGMENT: Record<string, OkasAdminTab> = {
  "": "overview",
  dashboard: "overview",
  overview: "overview",
  money: "money",
  revenue: "money",
  payments: "money",
  support: "support",
  tickets: "support",
};

function pathOnly(path: string): string {
  return (path || "").split("?")[0].split("#")[0];
}

// True for /admin and everything under it. Whole segments only.
export function isOkasAdminPath(path: string): boolean {
  const p = pathOnly(path);
  return p === "/admin" || p === "/admin/" || p.startsWith("/admin/");
}

export function okasAdminTabForPath(path: string): OkasAdminTab {
  const seg = (pathOnly(path).split("/")[2] || "").toLowerCase();
  return TAB_BY_SEGMENT[seg] || "overview";
}

// The one URL the given path should live at, so deep links stay stable.
export function okasAdminCanonicalPath(path: string): string {
  return CANONICAL_PATH_BY_TAB[okasAdminTabForPath(path)];
}

// True only on the Okass host: there /admin is Okass's, not the platform's.
export function isOkasHost(appId: string | null | undefined): boolean {
  return appId === OKAS_MODULE_ID;
}

// /admin/* belongs to Okass only on the Okass host.
export function isOkasAdminContext(appId: string | null | undefined, path: string): boolean {
  return isOkasHost(appId) && isOkasAdminPath(path);
}

// Where a platform admin/dev lands after login ON THE OKASS HOST.
// null = "not an Okass decision", leave the platform rule (post-login.ts) alone.
export function resolveOkasPostLoginPath(
  appId: string | null | undefined,
  role: string | undefined | null,
): string | null {
  if (!isOkasHost(appId)) return null;
  if (role === "admin" || role === "dev") return OKAS_ADMIN_HOME;
  return null;
}
