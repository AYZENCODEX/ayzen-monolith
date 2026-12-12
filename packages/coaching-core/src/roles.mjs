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

/**
 * Permissions only the workspace owner may hold. Billing and plan changes move money and
 * capacity, so a teacher / assistant can never get them, even if a future role grants "*" or
 * lists one of these by mistake.
 */
export const OWNER_ONLY_PERMISSIONS = Object.freeze([
  "subscription.manage",
  "plans.manage",
  "plans.override",
  "billing.pay",
  // The /admin console's messaging and workspace-settings screens change what every guardian
  // receives and what the workspace bills against, so a teacher / assistant can never hold them.
  "messaging.send",
  "settings.manage",
]);

export function isOwnerOnly(permission) {
  return OWNER_ONLY_PERMISSIONS.includes(permission);
}

export function can(role, permission) {
  const p = PERMISSIONS[role];
  if (!p) return false;
  if (isOwnerOnly(permission)) return role === "owner";
  return p === ALL || p.includes(permission);
}
