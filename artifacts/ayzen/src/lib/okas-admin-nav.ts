// lib/okas-admin-nav.ts - the Okass admin console tree, served under /admin on the
// Okass host.
//
// The hierarchy is the one in the approved v4 demo (pages 12-20 + the sidebar sheets):
//
//   ACADEMIC
//     Batch      -> Batch list      -> the selected batch   (only that batch's students)
//     Teacher    -> Teacher list    -> the selected teacher (only that teacher's students)
//     Individual -> All students    (one flat list, every student across every batch)
//     Student    -> Student list    -> the selected student (full student record)
//     Guardian   -> Guardian list   -> the selected guardian (linked students)
//   WORKSPACE
//     Overview / Money / Support    (the admin portal tabs that already existed)
//
// Only destinations that really exist are in the tree: no placeholder rows, and the
// coaching console link is marked external so it never lights up as the current page.
//
// This module is pure: no React, no fetch. It only answers "which page is this URL"
// and "which sidebar row is active", which keeps the routing rules unit-testable and
// keeps the sidebar from having to re-parse paths on its own.

export type OkasAdminView =
  | { kind: "overview" }
  | { kind: "money" }
  | { kind: "support" }
  | { kind: "batch-list" }
  | { kind: "batch"; id: number }
  | { kind: "teacher-list" }
  | { kind: "teacher"; id: number }
  | { kind: "individual" }
  | { kind: "student-list" }
  | { kind: "student"; id: number }
  | { kind: "guardian-list" }
  | { kind: "guardian"; phone: string }
  | { kind: "unknown" };

export interface OkasAdminNavItem {
  key: string;
  label: string;
  path: string;
  permission: string;
}

export interface OkasAdminNavGroup {
  kind: "group";
  key: string;
  label: string;
  /** Rows nested under the group; a group with one row still nests (the demo shape). */
  items: OkasAdminNavItem[];
}

export interface OkasAdminNavLeaf extends OkasAdminNavItem {
  kind: "item";
}

export type OkasAdminNavEntry = OkasAdminNavGroup | OkasAdminNavLeaf;

export interface OkasAdminNavSection {
  key: string;
  label: string;
  entries: OkasAdminNavEntry[];
}

/** Groups whose single row opens a record detail nested underneath it. */
export const OKAS_ADMIN_RECORD_GROUPS: readonly string[] = Object.freeze(["batch", "teacher", "student", "guardian"]);

/** Sidebar order. ACADEMIC first, exactly as specced, then the pre-existing tabs. */
export const OKAS_ADMIN_NAV: readonly OkasAdminNavSection[] = Object.freeze([
  {
    key: "academic",
    label: "Academic",
    entries: [
      {
        kind: "group",
        key: "batch",
        label: "Batch",
        items: [{ key: "batch-list", label: "Batch list", path: "/admin/batches", permission: "batches.view" }],
      },
      {
        kind: "group",
        key: "teacher",
        label: "Teacher",
        items: [{ key: "teacher-list", label: "Teacher list", path: "/admin/teachers", permission: "admin.view" }],
      },
      {
        kind: "item",
        key: "individual",
        label: "Individual",
        path: "/admin/students/individual",
        permission: "students.view",
      },
      {
        kind: "group",
        key: "student",
        label: "Student",
        items: [{ key: "student-list", label: "Student list", path: "/admin/students", permission: "students.view" }],
      },
      {
        kind: "group",
        key: "guardian",
        label: "Guardian",
        items: [{ key: "guardian-list", label: "Guardian list", path: "/admin/guardians", permission: "guardian.view" }],
      },
    ],
  },
  {
    key: "workspace",
    label: "Workspace",
    entries: [
      { kind: "item", key: "overview", label: "Overview", path: "/admin", permission: "admin.view" },
      { kind: "item", key: "money", label: "Money", path: "/admin/money", permission: "fees.view" },
      { kind: "item", key: "support", label: "Support", path: "/admin/support", permission: "admin.view" },
    ],
  },
]);

const POSITIVE_INT = /^[1-9]\d{0,15}$/;

function positiveInt(raw: string | undefined): number | null {
  if (!raw || !POSITIVE_INT.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

function safeDecode(raw: string): string | null {
  try {
    const v = decodeURIComponent(raw);
    return v.trim() ? v : null;
  } catch {
    return null;
  }
}

/**
 * Map a location to the admin page it addresses. Query strings and a trailing slash
 * are ignored; anything unrecognised is `unknown` so the caller can bounce it to
 * /admin instead of rendering a half-built page from a URL we never meant to serve.
 */
export function resolveOkasAdminView(location: string): OkasAdminView {
  const path = (location.split("?")[0] ?? "").replace(/\/+$/, "");
  if (path === "" || path === "/admin") return { kind: "overview" };
  const parts = path.split("/").filter(Boolean);
  if (parts[0] !== "admin") return { kind: "unknown" };
  const [, section, param, ...rest] = parts;
  if (rest.length > 0) return { kind: "unknown" };

  switch (section) {
    case undefined:
      return { kind: "overview" };
    case "dashboard":
      // The pre-split Okass link. Keep it working: it is the overview, not the AYZEN panel.
      return param === undefined ? { kind: "overview" } : { kind: "unknown" };
    case "money":
      return param === undefined ? { kind: "money" } : { kind: "unknown" };
    case "support":
      return param === undefined ? { kind: "support" } : { kind: "unknown" };
    case "batches": {
      if (param === undefined) return { kind: "batch-list" };
      const id = positiveInt(param);
      return id === null ? { kind: "unknown" } : { kind: "batch", id };
    }
    case "teachers": {
      if (param === undefined) return { kind: "teacher-list" };
      const id = positiveInt(param);
      return id === null ? { kind: "unknown" } : { kind: "teacher", id };
    }
    case "individual":
      // Short alias for the flat list; the canonical URL is /admin/students/individual.
      return param === undefined ? { kind: "individual" } : { kind: "unknown" };
    case "students": {
      if (param === undefined) return { kind: "student-list" };
      if (param === "individual") return { kind: "individual" };
      const id = positiveInt(param);
      return id === null ? { kind: "unknown" } : { kind: "student", id };
    }
    case "guardians": {
      if (param === undefined) return { kind: "guardian-list" };
      const phone = safeDecode(param);
      return phone === null ? { kind: "unknown" } : { kind: "guardian", phone };
    }
    default:
      return { kind: "unknown" };
  }
}

/** The canonical URL for a view. Detail views encode their id / phone. */
export function okasAdminViewPath(view: OkasAdminView): string {
  switch (view.kind) {
    case "overview":
      return "/admin";
    case "money":
      return "/admin/money";
    case "support":
      return "/admin/support";
    case "batch-list":
      return "/admin/batches";
    case "batch":
      return `/admin/batches/${view.id}`;
    case "teacher-list":
      return "/admin/teachers";
    case "teacher":
      return `/admin/teachers/${view.id}`;
    case "individual":
      return "/admin/students/individual";
    case "student-list":
      return "/admin/students";
    case "student":
      return `/admin/students/${view.id}`;
    case "guardian-list":
      return "/admin/guardians";
    case "guardian":
      return `/admin/guardians/${encodeURIComponent(view.phone)}`;
    case "unknown":
      return "/admin";
  }
}

/** Sidebar row key that owns this view, so a detail page keeps its list row lit. */
export function okasAdminActiveItem(view: OkasAdminView): string | null {
  switch (view.kind) {
    case "batch-list":
    case "batch":
      return "batch-list";
    case "teacher-list":
    case "teacher":
      return "teacher-list";
    case "individual":
      return "individual";
    case "student-list":
    case "student":
      return "student-list";
    case "guardian-list":
    case "guardian":
      return "guardian-list";
    case "overview":
      return "overview";
    case "money":
      return "money";
    case "support":
      return "support";
    default:
      return null;
  }
}

/** The collapsible group that owns this view, or null for a leaf row. */
export function okasAdminActiveGroup(view: OkasAdminView): string | null {
  const item = okasAdminActiveItem(view);
  if (!item) return null;
  for (const section of OKAS_ADMIN_NAV) {
    for (const entry of section.entries) {
      if (entry.kind === "group" && entry.items.some((i) => i.key === item)) return entry.key;
    }
  }
  return null;
}

/** Section key that owns this view, used for the breadcrumb. */
export function okasAdminActiveSection(view: OkasAdminView): string | null {
  const item = okasAdminActiveItem(view);
  if (!item) return null;
  for (const section of OKAS_ADMIN_NAV) {
    for (const entry of section.entries) {
      if (entry.kind === "item" && entry.key === item) return section.key;
      if (entry.kind === "group" && entry.items.some((i) => i.key === item)) return section.key;
    }
  }
  return null;
}

/** Label of the list row this view belongs to, for crumbs ("Batch list"). */
export function okasAdminActiveItemLabel(view: OkasAdminView): string | null {
  const item = okasAdminActiveItem(view);
  if (!item) return null;
  for (const section of OKAS_ADMIN_NAV) {
    for (const entry of section.entries) {
      if (entry.kind === "item" && entry.key === item) return entry.label;
      if (entry.kind === "group") {
        const hit = entry.items.find((i) => i.key === item);
        if (hit) return hit.label;
      }
    }
  }
  return null;
}

/** The record row that hangs under its list row, e.g. /admin/batches/12 -> "12". */
export function okasAdminRecordRef(view: OkasAdminView): string | null {
  switch (view.kind) {
    case "batch":
    case "teacher":
    case "student":
      return String(view.id);
    case "guardian":
      return view.phone;
    default:
      return null;
  }
}

/** Back link for a detail page: the list it belongs to. */
export function okasAdminListPath(view: OkasAdminView): string | null {
  switch (view.kind) {
    case "batch":
      return "/admin/batches";
    case "teacher":
      return "/admin/teachers";
    case "student":
      return "/admin/students";
    case "guardian":
      return "/admin/guardians";
    default:
      return null;
  }
}
