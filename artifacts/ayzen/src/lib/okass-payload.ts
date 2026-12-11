/**
 * Shape guards for the two payloads the Okass shell renders *before* any
 * page-level error handling exists: `GET /coaching/me` (gates the whole shell)
 * and `GET /coaching/console/summary` (feeds the sidebar alert badges).
 *
 * Why this file exists: both hooks used to hand `r.json()` straight to
 * render. A 2xx whose body is not the documented shape (an empty body, a
 * proxy/gateway page that happens to be 200, a stale `{"error":...}`, a body
 * with `money` but no `messages`) then reached `CoachingShell`, which reads
 * `data.workspace.name` and `summary.messages.failed`. Those reads are only
 * optional-chained on the *first* segment (`summary?.money.overdueCount`), so a
 * present-but-partial object throws a TypeError during render, the nearest
 * ErrorBoundary catches it and every Okass screen dies on the generic
 * "Reference XXXXXX" page instead of showing a retry card.
 *
 * The guards are deliberately pure and dependency-free so they can be unit
 * tested without React, a DOM or a network.
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `{ needsSetup: true }` is the documented "no workspace yet" answer. */
export function isNeedsSetup(value: unknown): boolean {
  return isRecord(value) && value.needsSetup === true;
}

/**
 * True only for a usable `GET /coaching/me` body: a workspace with a non-empty
 * name plus a role. Everything else must be treated as a failed load.
 */
export function isOkassMe(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.role !== "string" || value.role.trim() === "") return false;
  const workspace = value.workspace;
  if (!isRecord(workspace)) return false;
  return typeof workspace.name === "string" && workspace.name.trim() !== "";
}

/**
 * True only for a usable `GET /coaching/console/summary` body. The route always
 * returns `money` and `messages` objects (see api-server routes/coaching-console.ts),
 * so a body missing either is a broken response, not an empty one.
 */
export function isOkassConsoleSummary(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!isRecord(value.workspace)) return false;
  if (!isRecord(value.money) || !isRecord(value.messages)) return false;
  return true;
}

export interface OkassAlertCounts {
  overdue: number;
  pendingClaims: number;
  failedMessages: number;
  total: number;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/**
 * Reads the sidebar alert numbers without ever throwing, whatever shape the
 * summary arrived in. Replaces `summary?.money.overdueCount` style access.
 */
export function summaryCounts(summary: unknown): OkassAlertCounts {
  const money = isRecord(summary) && isRecord(summary.money) ? summary.money : {};
  const messages = isRecord(summary) && isRecord(summary.messages) ? summary.messages : {};
  const overdue = count(money.overdueCount);
  const pendingClaims = count(money.pendingClaims);
  const failedMessages = count(messages.failed);
  return { overdue, pendingClaims, failedMessages, total: overdue + pendingClaims + failedMessages };
}
