export const ROLES = Object.freeze(["owner", "assistant"]);

const ALL = "*";
export const PERMISSIONS = Object.freeze({
  owner: ALL,
  assistant: Object.freeze([
    "console.view", "batches.view", "students.view", "students.enroll",
    "presence.mark", "presence.view", "guardian.view", "notes.manage", "tests.enter",
  ]),
});

export function can(role, permission) {
  const p = PERMISSIONS[role];
  if (!p) return false;
  return p === ALL || p.includes(permission);
}
