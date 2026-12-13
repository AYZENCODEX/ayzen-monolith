// Regression tests for the Okass admin console tree (lib/okas-admin-nav.ts).
//
// These pin the routing contract the sidebar and the /admin dispatcher share: the
// five specced groups resolve to their own pages, a detail URL only opens a detail
// page for a real id/phone, and anything else falls back to the overview instead of
// rendering a page from a URL we never meant to serve. They also pin that every
// admin row stays inside /admin, so the /coaching console and the AYZEN platform
// admin are not reachable from this tree.
import test from "node:test";
import assert from "node:assert/strict";
import {
  OKAS_ADMIN_NAV,
  OKAS_ADMIN_RECORD_GROUPS,
  okasAdminActiveGroup,
  okasAdminActiveItem,
  okasAdminActiveItemLabel,
  okasAdminActiveSection,
  okasAdminListPath,
  okasAdminRecordRef,
  okasAdminViewPath,
  resolveOkasAdminView,
} from "./okas-admin-nav";

test("the sidebar keeps the specced order: the Academic record tree leads", () => {
  assert.deepEqual(
    OKAS_ADMIN_NAV.map((s) => s.label),
    ["Academic", "Finance", "Workspace"],
  );
  assert.deepEqual(
    OKAS_ADMIN_NAV[0].entries.slice(0, 5).map((e) => e.label),
    ["Batch", "Teacher", "Individual", "Student", "Guardian"],
  );
  assert.deepEqual(OKAS_ADMIN_RECORD_GROUPS, ["batch", "teacher", "student", "guardian"]);
});

test("all 31 demo pages are routable under /admin", () => {
  // 12 record screens + the 19 operations screens from the approved v4 demo (02-11, 21-29).
  const expected: Array<[string, string]> = [
    ["/admin", "overview"],
    ["/admin/money", "money"],
    ["/admin/support", "support"],
    ["/admin/batches", "batch-list"],
    ["/admin/batches/7", "batch"],
    ["/admin/teachers", "teacher-list"],
    ["/admin/teachers/3", "teacher"],
    ["/admin/students/individual", "individual"],
    ["/admin/students", "student-list"],
    ["/admin/students/41", "student"],
    ["/admin/guardians", "guardian-list"],
    ["/admin/guardians/01712345678", "guardian"],
    ["/admin/hierarchy/students", "hierarchy-students"],
    ["/admin/hierarchy/guardians", "hierarchy-guardians"],
    ["/admin/attendance", "attendance"],
    ["/admin/performance", "performance"],
    ["/admin/exams", "exams"],
    ["/admin/revenue", "revenue"],
    ["/admin/expenses", "expenses"],
    ["/admin/fees", "fees"],
    ["/admin/payments", "payments"],
    ["/admin/plans", "plans"],
    ["/admin/orders", "orders"],
    ["/admin/subscriptions", "subscriptions"],
    ["/admin/accounts", "accounts"],
    ["/admin/requests", "requests"],
    ["/admin/announcements", "announcements"],
    ["/admin/sms", "sms"],
    ["/admin/settings", "settings"],
    ["/admin/audit", "audit"],
    ["/admin/roles", "roles"],
  ];
  assert.equal(expected.length, 31);
  for (const [path, kind] of expected) {
    const view = resolveOkasAdminView(path);
    assert.equal(view.kind, kind, `${path} must open the ${kind} page`);
    // ...and the view must render the same path back, so a link and its page never drift.
    assert.equal(okasAdminViewPath(view), path, `${kind} must render ${path}`);
  }
  // Every operations row also has to be reachable from the sidebar itself.
  const sidebarPaths = OKAS_ADMIN_NAV.flatMap((sec) =>
    sec.entries.flatMap((e) => ("items" in e ? e.items.map((i) => i.path) : [e.path])),
  );
  for (const path of expected.map(([p]) => p)) {
    if (path === "/admin/batches/7" || path === "/admin/teachers/3" || path === "/admin/students/41" || path === "/admin/guardians/01712345678") continue;
    assert.ok(sidebarPaths.includes(path), `${path} is missing from the sidebar`);
  }
});

test("every sidebar row points inside /admin and resolves to a real page", () => {
  for (const section of OKAS_ADMIN_NAV) {
    for (const entry of section.entries) {
      const rows = entry.kind === "item" ? [entry] : entry.items;
      for (const row of rows) {
        assert.ok(row.path.startsWith("/admin"), row.path);
        assert.notEqual(resolveOkasAdminView(row.path).kind, "unknown", row.path);
        assert.equal(okasAdminActiveItem(resolveOkasAdminView(row.path)), row.key, row.path);
        assert.equal(okasAdminActiveSection(resolveOkasAdminView(row.path)), section.key, row.path);
      }
    }
  }
});

test("list pages resolve", () => {
  assert.deepEqual(resolveOkasAdminView("/admin"), { kind: "overview" });
  assert.deepEqual(resolveOkasAdminView("/admin/"), { kind: "overview" });
  assert.deepEqual(resolveOkasAdminView("/admin/batches"), { kind: "batch-list" });
  assert.deepEqual(resolveOkasAdminView("/admin/batches/"), { kind: "batch-list" });
  assert.deepEqual(resolveOkasAdminView("/admin/teachers"), { kind: "teacher-list" });
  assert.deepEqual(resolveOkasAdminView("/admin/students"), { kind: "student-list" });
  assert.deepEqual(resolveOkasAdminView("/admin/guardians"), { kind: "guardian-list" });
});

test("Individual is the flat list at /admin/students/individual", () => {
  assert.deepEqual(resolveOkasAdminView("/admin/students/individual"), { kind: "individual" });
  assert.equal(okasAdminViewPath({ kind: "individual" }), "/admin/students/individual");
  // The short alias is accepted but always canonicalised to the demo URL.
  assert.deepEqual(resolveOkasAdminView("/admin/individual"), { kind: "individual" });
  assert.equal(okasAdminActiveItem(resolveOkasAdminView("/admin/individual")), "individual");
  assert.equal(okasAdminActiveItemLabel(resolveOkasAdminView("/admin/individual")), "Individual");
});

test("detail pages resolve and keep their list row active", () => {
  const batch = resolveOkasAdminView("/admin/batches/42");
  assert.deepEqual(batch, { kind: "batch", id: 42 });
  assert.equal(okasAdminActiveItem(batch), "batch-list");
  assert.equal(okasAdminActiveGroup(batch), "batch");
  assert.equal(okasAdminActiveItemLabel(batch), "Batch list");
  assert.equal(okasAdminRecordRef(batch), "42");
  assert.equal(okasAdminListPath(batch), "/admin/batches");

  const teacher = resolveOkasAdminView("/admin/teachers/7");
  assert.deepEqual(teacher, { kind: "teacher", id: 7 });
  assert.equal(okasAdminActiveItem(teacher), "teacher-list");
  assert.equal(okasAdminActiveGroup(teacher), "teacher");
  assert.equal(okasAdminListPath(teacher), "/admin/teachers");

  const student = resolveOkasAdminView("/admin/students/1203");
  assert.deepEqual(student, { kind: "student", id: 1203 });
  assert.equal(okasAdminActiveItem(student), "student-list");
  assert.equal(okasAdminListPath(student), "/admin/students");

  // A guardian is addressed by phone, which has to survive the URL round trip.
  const guardian = resolveOkasAdminView("/admin/guardians/%2B8801712345678");
  assert.deepEqual(guardian, { kind: "guardian", phone: "+8801712345678" });
  assert.equal(okasAdminActiveItem(guardian), "guardian-list");
  assert.equal(okasAdminViewPath(guardian), "/admin/guardians/%2B8801712345678");
  assert.equal(okasAdminListPath(guardian), "/admin/guardians");
});

test("a detail URL needs a real id, not any string", () => {
  for (const p of [
    "/admin/batches/abc",
    "/admin/batches/0",
    "/admin/batches/-3",
    "/admin/batches/1.5",
    "/admin/teachers/new",
    "/admin/students/undefined",
  ]) {
    assert.equal(resolveOkasAdminView(p).kind, "unknown", p);
  }
});

test("unknown or foreign URLs are not admin pages", () => {
  for (const p of [
    "/admin/users",
    "/admin/dashboard/extra",
    "/admin/batches/1/edit",
    "/teacher/students",
    "/teacher/admin",
    "/admin/individual/9",
    "/admin/students/individual/9",
  ]) {
    assert.equal(resolveOkasAdminView(p).kind, "unknown", p);
  }
  // An empty location is the overview: the Okass host root never opens a detail page.
  assert.deepEqual(resolveOkasAdminView(""), { kind: "overview" });
  assert.equal(okasAdminViewPath({ kind: "unknown" }), "/admin");
});

test("the pre-split /admin/dashboard link still lands on the overview", () => {
  assert.deepEqual(resolveOkasAdminView("/admin/dashboard"), { kind: "overview" });
  assert.deepEqual(resolveOkasAdminView("/admin/money"), { kind: "money" });
  assert.deepEqual(resolveOkasAdminView("/admin/support"), { kind: "support" });
});

test("query strings do not change the page", () => {
  assert.deepEqual(resolveOkasAdminView("/admin/students?q=rahim&page=2"), { kind: "student-list" });
  assert.deepEqual(resolveOkasAdminView("/admin/batches/9?tab=students"), { kind: "batch", id: 9 });
  assert.deepEqual(resolveOkasAdminView("/admin/students/individual?batch=4"), { kind: "individual" });
});

test("path and view round-trip", () => {
  const views = [
    { kind: "batch", id: 3 },
    { kind: "teacher", id: 11 },
    { kind: "student", id: 900 },
    { kind: "guardian", phone: "01712345678" },
    { kind: "individual" },
    { kind: "student-list" },
    { kind: "overview" },
  ] as const;
  for (const v of views) {
    assert.deepEqual(resolveOkasAdminView(okasAdminViewPath(v)), v);
  }
});

test("the /admin dispatcher has a page for every routable view kind", async () => {
  // A path that resolves but has no case in the switch renders the unknown page, which is how
  // a "19 pages done" claim quietly turns into 12. Pin the dispatcher against the tree.
  const fs = await import("node:fs");
  const path = await import("node:path");
  // Run from artifacts/ayzen (the app package); the dispatcher lives beside this lib.
  const source = fs.readFileSync(path.resolve(process.cwd(), "src/pages/coaching/admin-console.tsx"), "utf8");
  const kinds = new Set<string>();
  for (const section of OKAS_ADMIN_NAV) {
    for (const entry of section.entries) {
      if ("items" in entry) for (const item of entry.items) kinds.add(item.key);
      else kinds.add(entry.key);
    }
  }
  kinds.add("batch");
  kinds.add("teacher");
  kinds.add("student");
  kinds.add("guardian");
  for (const kind of kinds) {
    assert.ok(source.includes(`case "${kind}":`), `/admin has no page for the "${kind}" view`);
  }
});
