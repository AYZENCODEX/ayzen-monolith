import { can } from "./roles.mjs";

// Sidebar hierarchy (opened by the 3-dot button). `permission` gates visibility.
export const NAV = Object.freeze([
  { key: "console", label: "Console", path: "/coaching/console", permission: "console.view" },
  { key: "batches", label: "Batches", permission: "batches.view", children: [
    { key: "batch-dashboard", label: "Batch List · students", path: "/coaching/batches", permission: "batches.view" },
    { key: "batch-create", label: "Create Batch", path: "/coaching/batches/new", permission: "batches.manage" },
    { key: "batch-progress", label: "Batch Progress", path: "/coaching/batches/progress", permission: "batches.view" },
  ]},
  { key: "students", label: "Students", permission: "students.view", children: [
    { key: "student-list", label: "Individual · all students", path: "/coaching/students", permission: "students.view" },
    { key: "student-enroll", label: "Enroll Student", path: "/coaching/students/new", permission: "students.enroll" },
    { key: "student-test", label: "Student Test", path: "/coaching/students/tests", permission: "tests.enter" },
    { key: "student-progress", label: "Progress & Improvement", path: "/coaching/students/progress", permission: "students.view" },
  ]},
  // Teacher list → that teacher's students. Owner-level: it doubles as payroll admin.
  { key: "teachers", label: "Teachers · students", path: "/coaching/teachers", permission: "admin.view" },
  { key: "presence", label: "Presence", permission: "presence.view", children: [
    { key: "presence-today", label: "Today", path: "/coaching/presence", permission: "presence.mark" },
    { key: "presence-report", label: "Absent / Late + Performance", path: "/coaching/presence/report", permission: "presence.view" },
  ]},
  { key: "payments", label: "Payments", permission: "payments.view", children: [
    { key: "payment-batch", label: "Overview", path: "/coaching/payments", permission: "payments.view" },
    { key: "payment-due", label: "Due List", path: "/coaching/payments/due", permission: "payments.view" },
    { key: "payment-verify", label: "Verify Requests", path: "/coaching/payments/verify", permission: "payments.verify" },
    { key: "payment-invoices", label: "Invoices", path: "/coaching/payments/invoices", permission: "payments.view" },
    { key: "payment-history", label: "History", path: "/coaching/payments/history", permission: "payments.view" },
    { key: "payment-revenue", label: "Revenue", path: "/coaching/payments/revenue", permission: "payments.view" },
  ]},
  { key: "guardian", label: "Guardians · students", path: "/coaching/guardians", permission: "guardian.view" },
  { key: "notes", label: "Notes", path: "/coaching/notes", permission: "notes.manage" },
  { key: "subscription", label: "Plans & Subscription", path: "/coaching/subscription", permission: "subscription.manage" },
  { key: "privacy", label: "Privacy", path: "/coaching/privacy", permission: "settings.manage" },
  { key: "messages", label: "Message Log", path: "/coaching/messages", permission: "guardian.view" },
  { key: "settings", label: "Settings", path: "/coaching/settings", permission: "settings.manage" },
]);

/** Only the items (and children) `role` may see. Parents with no visible children are dropped. */
export function navForRole(role) {
  const out = [];
  for (const item of NAV) {
    if (!can(role, item.permission)) continue;
    if (!item.children) { out.push({ ...item }); continue; }
    const children = item.children.filter((c) => can(role, c.permission)).map((c) => ({ ...c }));
    if (children.length) out.push({ ...item, children });
  }
  return out;
}
