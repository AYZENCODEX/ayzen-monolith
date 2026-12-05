export const ROLES = Object.freeze(["owner", "assistant"]);

const ALL = "*";
export const PERMISSIONS = Object.freeze({
  owner: ALL,
  assistant: Object.freeze([
    "console.view", "batches.view", "students.view", "students.enroll",
    "presence.mark", "presence.view", "guardian.view", "notes.manage", "tests.enter",
    // The console's request queue is a teacher-facing inbox; deciding and admin stay owner-only.
    "requests.view", "requests.create",
  ]),
});

export function can(role, permission) {
  const p = PERMISSIONS[role];
  if (!p) return false;
  return p === ALL || p.includes(permission);
}
