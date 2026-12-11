import test from "node:test";
import assert from "node:assert/strict";
import {
  isOkassMe,
  isOkassConsoleSummary,
  isNeedsSetup,
  summaryCounts,
} from "./okass-payload";

/**
 * Regression suite for the Okass workspace-load / overview crash.
 *
 * The inputs below are the bodies that used to reach `CoachingShell` and throw
 * while rendering, which surfaced as the generic "Reference XXXXXX" error page
 * on every /coaching route. Each case is asserted twice: the guard rejects the
 * payload, and reading the alert counts off it does not throw.
 */

const EMPTY_OBJECT = {};
const ERROR_200 = { error: "Unauthorized", code: "no_workspace" };
const HTML_BODY = "<!doctype html><html><body>Service Unavailable</body></html>";
const ME_WITHOUT_WORKSPACE = { role: "owner" };
const ME_WITHOUT_ROLE = { workspace: { id: 1, name: "Rahim Sir's Academy", planKey: "go" } };
const ME_WITH_BLANK_NAME = { role: "owner", workspace: { id: 1, name: "   ", planKey: "go" } };

const VALID_ME = {
  role: "owner",
  permissions: ["console.view"],
  workspace: { id: 1, name: "Rahim Sir's Academy", planKey: "go" },
};

test("a partial or non-JSON 2xx is rejected as a workspace payload", () => {
  for (const body of [EMPTY_OBJECT, ERROR_200, HTML_BODY, null, undefined, "ok", 200, [], ME_WITHOUT_WORKSPACE, ME_WITHOUT_ROLE, ME_WITH_BLANK_NAME]) {
    assert.equal(isOkassMe(body), false, `expected rejection for ${JSON.stringify(body)}`);
  }
});

test("a real workspace payload is accepted", () => {
  assert.equal(isOkassMe(VALID_ME), true);
});

test("needsSetup is only matched when it is explicitly true", () => {
  assert.equal(isNeedsSetup({ needsSetup: true }), true);
  assert.equal(isNeedsSetup({ needsSetup: false }), false);
  assert.equal(isNeedsSetup(EMPTY_OBJECT), false);
  assert.equal(isNeedsSetup(HTML_BODY), false);
});

test("the shell's old direct access threw on a workspace-only body", () => {
  // What CoachingShell used to do: `const {"needsSetup"} in data` -> false,
  // then `data.workspace.name.slice(0, 2)`. This is the crash.
  const data = ME_WITHOUT_WORKSPACE as { workspace?: { name: string } };
  assert.throws(() => data.workspace!.name.slice(0, 2).toUpperCase(), TypeError);
  assert.equal(isOkassMe(data), false, "guard must reject before render");
});

test("console summary guard rejects bodies missing money or messages", () => {
  assert.equal(isOkassConsoleSummary(EMPTY_OBJECT), false);
  assert.equal(isOkassConsoleSummary(ERROR_200), false);
  assert.equal(isOkassConsoleSummary({ workspace: {}, money: { overdueCount: 0 } }), false);
  assert.equal(isOkassConsoleSummary({ workspace: {}, messages: { failed: 0 } }), false);
  assert.equal(isOkassConsoleSummary(null), false);
});

test("console summary guard accepts the documented shape", () => {
  const body = {
    workspace: { name: "Rahim Sir's Academy", role: "owner", planKey: "go" },
    counts: { students: 12, activeBatches: 3, newStudentsThisMonth: 2 },
    money: { openInvoices: 4, duesTotal: 8000, overdueCount: 2, collectedThisMonth: 5000, pendingClaims: 1, pendingClaimsAmount: 1500 },
    messages: { queued: 0, failed: 3, sentLast7Days: 20, skipped: 1 },
  };
  assert.equal(isOkassConsoleSummary(body), true);
});

test("alert counts never throw, whatever the summary looks like", () => {
  const cases: unknown[] = [undefined, null, EMPTY_OBJECT, ERROR_200, HTML_BODY, "nope", [], { money: null }, { money: { overdueCount: "2" }, messages: { failed: null } }];
  for (const body of cases) {
    assert.deepEqual(summaryCounts(body), { overdue: 0, pendingClaims: 0, failedMessages: 0, total: 0 });
  }
});

test("the badge memo's old access threw when money was present but messages was not", () => {
  // `summary?.messages.failed` only guards `summary`, so this body threw.
  const summary = { money: { overdueCount: 1, pendingClaims: 2 } } as { messages?: { failed: number } };
  assert.throws(() => summary.messages!.failed, TypeError);
  assert.deepEqual(summaryCounts(summary), { overdue: 1, pendingClaims: 2, failedMessages: 0, total: 3 });
});

test("alert counts read the real numbers when the summary is complete", () => {
  assert.deepEqual(
    summaryCounts({ money: { overdueCount: 2, pendingClaims: 1 }, messages: { failed: 3 } }),
    { overdue: 2, pendingClaims: 1, failedMessages: 3, total: 6 },
  );
});
