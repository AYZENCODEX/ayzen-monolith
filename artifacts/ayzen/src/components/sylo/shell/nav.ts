/**
 * Sylo navigation tree — the single source of truth for the rail and the
 * mobile bottom bar. Mirrors the approved prototype (design/sylo-redesign).
 *
 * `match` lists the path prefixes that light an item up, most specific first,
 * so a detail page (/vault/entity/12) keeps its list highlighted.
 */
import { accountPath } from "@/lib/sylo-routes";

export type Tone = "brass" | "patina" | "copper" | "slate" | "moss" | "rose";

export interface NavLeaf { key: string; label: string; href: string; tone?: Tone; match: string[]; kids?: NavLeaf[] }
export interface NavGroup { key: string; label: string; tone: Tone; href: string; match: string[]; kids?: NavLeaf[] }

export const NAV: NavGroup[] = [
  {
    key: "console", label: "Console", tone: "brass", href: "/vault", match: ["=", "/vault/console"],
    kids: [
      // match [] on purpose: highlighted by the shell when the group is active and no other leaf is.
      { key: "console-dashboard", label: "Dashboard", href: "/vault", tone: "brass", match: [] },
      { key: "console-entity", label: "Entity", href: "/vault/console/entity", tone: "brass", match: ["/vault/console/entity"] },
      { key: "console-local", label: "Local account", href: "/vault/console/local", tone: "patina", match: ["/vault/console/local"] },
      { key: "console-kyc", label: "KYC", href: "/vault/console/kyc", tone: "copper", match: ["/vault/console/kyc"] },
      { key: "console-game", label: "Game", href: "/vault/console/game", tone: "slate", match: ["/vault/console/game"] },
      { key: "console-enrollment", label: "Enrollment", href: "/vault/console/enrollment", tone: "slate", match: ["/vault/console/enrollment"] },
    ],
  },
  {
    key: "accounts", label: "Accounts", tone: "brass", href: accountPath("entity", "management"), match: [],
    kids: [
      { key: "entity", label: "Entity", href: accountPath("entity", "management"), tone: "brass", match: ["/vault/account/entity", "/vault/entity"],
        kids: [
          { key: "entity-dashboard", label: "Dashboard", href: "/vault/entity/dashboard", tone: "brass", match: ["/vault/entity/dashboard"] },
          { key: "entity-credentials", label: "Credentials", href: "/vault/entity/credentials", tone: "brass", match: ["/vault/entity/credentials"] },
          { key: "entity-info", label: "Info", href: "/vault/entity/info", tone: "brass", match: ["/vault/entity/info"] },
        ] },
      { key: "local", label: "Local accounts", href: accountPath("local", "management"), tone: "patina", match: ["/vault/account/local", "/vault/local"],
        kids: [
          { key: "local-dashboard", label: "Dashboard", href: "/vault/local/dashboard", tone: "patina", match: ["/vault/local/dashboard"] },
          { key: "local-credentials", label: "Credentials", href: "/vault/local/credentials", tone: "patina", match: ["/vault/local/credentials"] },
          { key: "local-info", label: "Info", href: "/vault/local/info", tone: "patina", match: ["/vault/local/info"] },
        ] },
      { key: "game", label: "Game accounts", href: accountPath("game", "management"), tone: "slate", match: ["/vault/account/game", "/vault/game"],
        kids: [
          { key: "game-dashboard", label: "Dashboard", href: "/vault/game/dashboard", tone: "slate", match: ["/vault/game/dashboard"] },
          { key: "game-credentials", label: "Credentials", href: "/vault/game/credentials", tone: "slate", match: ["/vault/game/credentials"] },
          { key: "game-info", label: "Info", href: "/vault/game/info", tone: "slate", match: ["/vault/game/info"] },
        ] },
      { key: "enrollment", label: "Enrollment", href: "/vault/enrollment/overview", tone: "slate", match: ["/vault/enrollment", "/vault/projects"] },
    ],
  },
  {
    key: "kyc", label: "KYC", tone: "copper", href: accountPath("kyc", "management"), match: [],
    kids: [
      { key: "kyc-entries", label: "KYC entries", href: accountPath("kyc", "management"), tone: "copper", match: ["/vault/account/kyc", "/vault/kyc/enrolled", "/vault/kyc/"],
        kids: [
          { key: "kyc-dashboard", label: "Dashboard", href: "/vault/kyc/dashboard", tone: "copper", match: ["/vault/kyc/dashboard"] },
          { key: "kyc-credentials", label: "Credentials", href: "/vault/kyc/credentials", tone: "copper", match: ["/vault/kyc/credentials"] },
          { key: "kyc-info", label: "Info", href: "/vault/kyc/info", tone: "copper", match: ["/vault/kyc/info"] },
        ] },
      { key: "kyc-data", label: "Data entity", href: "/vault/kyc/data/overview", tone: "copper", match: ["/vault/kyc/data"] },
    ],
  },
  {
    key: "access", label: "Access", tone: "patina", href: "/vault/access/entity", match: [],
    kids: [
      { key: "access-entity", label: "Entity", href: "/vault/access/entity", tone: "brass", match: ["/vault/access/entity"] },
      { key: "access-local", label: "Local accounts", href: "/vault/access/local", tone: "patina", match: ["/vault/access/local"] },
      { key: "access-kyc", label: "KYC", href: "/vault/access/kyc", tone: "copper", match: ["/vault/access/kyc"] },
      { key: "access-game", label: "Game", href: "/vault/access/game", tone: "slate", match: ["/vault/access/game"] },
      { key: "access-enrollment", label: "Enrollment", href: "/vault/access/enrollment", tone: "slate", match: ["/vault/access/enrollment"] },
    ],
  },
  {
    key: "records", label: "Records", tone: "brass", href: "/vault/activity", match: [],
    kids: [
      { key: "activity", label: "Activity log", href: "/vault/activity", tone: "brass", match: ["/vault/activity"] },
      { key: "shared", label: "Shared", href: "/vault/shared", tone: "brass", match: ["/vault/shared"] },
      { key: "data", label: "Import / export", href: "/vault/migration", tone: "brass", match: ["/vault/migration", "/vault/snapshot"] },
      { key: "compliance", label: "Compliance", href: "/vault/compliance", tone: "brass", match: ["/vault/compliance"] },
    ],
  },
  {
    key: "other", label: "Other", tone: "patina", href: "/vault/2fa/overview", match: [],
    kids: [
      { key: "2fa", label: "Two-factor", href: "/vault/2fa/overview", tone: "patina", match: ["/vault/2fa/overview"],
        kids: [
          { key: "2fa-overview", label: "Overview", href: "/vault/2fa/overview", tone: "patina", match: ["/vault/2fa/overview"] },
          { key: "2fa-entity", label: "Entity", href: "/vault/2fa/entity", tone: "brass", match: ["/vault/2fa/entity"] },
          { key: "2fa-local", label: "Local account", href: "/vault/2fa/local", tone: "patina", match: ["/vault/2fa/local"] },
          { key: "2fa-kyc", label: "KYC", href: "/vault/2fa/kyc", tone: "copper", match: ["/vault/2fa/kyc"] },
          { key: "2fa-game", label: "Game", href: "/vault/2fa/game", tone: "slate", match: ["/vault/2fa/game"] },
          { key: "2fa-enrollment", label: "Enrollment", href: "/vault/2fa/enrollment", tone: "slate", match: ["/vault/2fa/enrollment"] },
        ] },
      { key: "wallet", label: "Wallet hub", href: "/vault/wallet-hub/overview", tone: "moss", match: ["/vault/wallet-hub"] },
      { key: "backup", label: "Backup codes", href: "/vault/backup/overview", tone: "patina", match: ["/vault/backup"] },
      { key: "emergency", label: "Emergency access", href: "/vault/emergency-access", tone: "patina", match: ["/vault/emergency-access"] },
    ],
  },
  {
    key: "credit", label: "Credit", tone: "moss", href: "/vault/credit", match: ["="],
    kids: [
      { key: "orders", label: "Order", href: "/vault/credit/orders", tone: "moss", match: ["/vault/credit/orders"] },
      { key: "subscription", label: "Subscription", href: "/vault/credit/plans", tone: "moss", match: ["/vault/credit/plans", "/subscription"] },
      { key: "payment-methods", label: "Payment method", href: "/vault/credit/payment-methods", tone: "moss", match: ["/vault/credit/payment-methods"] },
      { key: "usage", label: "Usage", href: "/vault/credit/usage", tone: "moss", match: ["/vault/credit/usage"] },
    ],
  },
  { key: "zynth", label: "Zynth AI", tone: "patina", href: "/vault/zynth", match: ["/vault/zynth", "/assistant"] },
  {
    key: "settings", label: "Settings", tone: "slate", href: "/vault/settings", match: ["="],
    kids: [
      { key: "security", label: "Security", href: "/vault/security", tone: "patina", match: ["/vault/security"] },
      { key: "connectors", label: "Connectors", href: "/vault/settings/connectors", tone: "slate", match: ["/vault/settings/connectors"] },
      { key: "devkeys", label: "Developer keys", href: "/vault/developer", tone: "slate", match: ["/vault/developer", "/developer"] },
    ],
  },
];

const hit = (path: string, prefix: string) =>
  path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : prefix + "/");

const flatLeaves = (ks: NavLeaf[] | undefined): NavLeaf[] => (ks ?? []).flatMap((k) => [k, ...flatLeaves(k.kids)]);

/** /vault/entity/7/credentials lights the Entity → Credentials item, like /vault/entity/credentials. */
const ENTITY_VIEW = /^\/vault\/(entity|local|kyc|game)\/\d+\/(dashboard|credentials|info)(\/|$)/;

/** Longest matching prefix wins, so /vault/settings/connectors beats /vault/settings. */
export function activeLeaf(rawPath: string): { group: NavGroup | null; leaf: NavLeaf | null } {
  const ev = ENTITY_VIEW.exec(rawPath);
  const path = ev ? `/vault/${ev[1]}/${ev[2]}` : rawPath;
  let best: { group: NavGroup | null; leaf: NavLeaf | null; len: number } = { group: null, leaf: null, len: -1 };
  for (const g of NAV) {
    if (g.match.includes("=") && path === g.href && g.href.length > best.len) best = { group: g, leaf: null, len: g.href.length };
    for (const m of g.match) {
      if (m !== "=" && hit(path, m) && m.length > best.len) best = { group: g, leaf: null, len: m.length };
    }
    for (const k of flatLeaves(g.kids)) {
      for (const m of k.match) {
        if (hit(path, m) && m.length > best.len) best = { group: g, leaf: k, len: m.length };
      }
    }
  }
  return { group: best.group, leaf: best.leaf };
}

export const MOBILE_BAR: { label: string; href: string; group: string }[] = [
  { label: "Home", href: "/vault", group: "console" },
  { label: "Accounts", href: accountPath("entity", "management"), group: "accounts" },
  { label: "Access", href: "/vault/access/entity", group: "access" },
  { label: "Records", href: "/vault/activity", group: "records" },
  { label: "Settings", href: "/vault/settings", group: "settings" },
];

/** Items behind the mobile "More" button — everything the 5 tabs don't reach. */
export const MORE_ITEMS: { label: string; href: string; group: string }[] = [
  { label: "Credit · Orders", href: "/vault/credit", group: "credit" },
  { label: "Credit · Payment methods", href: "/vault/credit/payment-methods", group: "credit" },
  { label: "Credit · Usage", href: "/vault/credit/usage", group: "credit" },
  { label: "Subscription", href: "/vault/credit/plans", group: "credit" },
  { label: "Zynth AI", href: "/vault/zynth", group: "zynth" },
];

/** Groups that light the same mobile tab (KYC is reached through Accounts on mobile). */
export const MOBILE_GROUP_ALIAS: Record<string, string> = { kyc: "accounts", other: "records", credit: "settings", zynth: "settings" };
