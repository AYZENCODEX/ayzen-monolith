import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
// @ts-expect-error — plain .mjs test support, no type declarations
import { harness } from "./test-support/coaching-harness/runner.mjs";

/**
 * OKASS Android Phase 1D-Y (F5) — the audit trail covers the money, roster and subscription mutations the Android app will
 * trigger. Source-level (a handler's success path needs real rows, which the harness does not have) plus one behavioural
 * check of the audit writer. Audit writes are best effort and happen after the mutation commits (see lib/coaching-audit.ts).
 */
const routesDir = resolve(dirname(fileURLToPath(import.meta.url)), "../routes");
const sources = readdirSync(routesDir).filter((f) => /^coaching.*\.ts$/.test(f)).map((f) => ({ f, s: readFileSync(resolve(routesDir, f), "utf8") }));
const all = sources.map((x) => x.s).join("\n");

/** Every writeAudit({...}) literal: its action, entity and the keys of its meta object. */
function auditCalls() {
  const out: { file: string; action: string; entity: string; metaKeys: string[] }[] = [];
  for (const { f, s } of sources) {
    for (let i = s.indexOf("writeAudit({"); i !== -1; i = s.indexOf("writeAudit({", i + 1)) {
      let d = 0, j = i + "writeAudit(".length;
      for (; j < s.length; j++) { if (s[j] === "{") d++; else if (s[j] === "}") { d--; if (d === 0) break; } }
      const call = s.slice(i, j + 1);
      const action = /action:\s*(?:"([^"]+)"|[^,"]*"([^"]+)"[^,"]*"([^"]+)")/.exec(call);
      const entity = /entity:\s*"([^"]+)"/.exec(call);
      const meta = /meta:\s*\{([^}]*)\}/.exec(call);
      const keys = meta ? [...meta[1]!.matchAll(/(\w+)\s*(?::|,|$)/g)].map((m) => m[1]!) : [];
      if (action && entity) out.push({ file: f, action: action[1] ?? `${action[2]}|${action[3]}`, entity: entity[1]!, metaKeys: keys });
    }
  }
  return out;
}

const REQUIRED = [
  "invoices.generated", "invoice.created", "payment.claimed", "invoice.marked_paid", "invoice.voided", "payment.confirmed", "payment.rejected",
  "bill.generated", "bill.paid", "subscription.plan_changed",
  "student.created", "student.updated", "enrollment.created", "enrollment.updated",
  "batch.created", "batch.updated", "batch.archived|batch.unarchived",
];

test("F5: every money, roster and subscription mutation writes an audit entry", () => {
  const found = new Set(auditCalls().map((c) => c.action));
  for (const a of REQUIRED) assert.ok(found.has(a), `no audit entry for ${a}`);
});

test("F5: audit detail holds ids and counts, never phone numbers, names, notes or student money", () => {
  const forbidden = /phone|name|note|reason|body|address|email|amount|fee|price|total/i;
  const allowedPlatformBilling = new Set(["bill.generated", "subscription.plan_changed", "bill.paid"]); // the workspace's own AYZEN bill, reviewed
  for (const c of auditCalls()) {
    if (allowedPlatformBilling.has(c.action)) continue;
    for (const k of c.metaKeys) assert.ok(!forbidden.test(k), `${c.action}: meta key "${k}" may carry personal or money detail`);
  }
});

test("F5: every audit write names the workspace, the acting user and the caller's ip", () => {
  for (let i = all.indexOf("writeAudit({"); i !== -1; i = all.indexOf("writeAudit({", i + 1)) {
    const call = all.slice(i, all.indexOf("});", i));
    assert.match(call, /workspaceId:\s*m\.workspaceId/, call.slice(0, 120));
    assert.match(call, /actorUserId:\s*m\.userId/, call.slice(0, 120));
    assert.match(call, /ip:\s*clientIp\(req\)/, call.slice(0, 120));
  }
});

test("F5: the audit writer stores the entry as given and never throws into the caller", async () => {
  const h = harness(); h.reset();
  const { writeAudit } = await import("./coaching-audit.ts");
  await writeAudit({ workspaceId: 1, actorUserId: 101, action: "x.y", entity: "e", entityId: 5, meta: { a: 1 }, ip: "1.2.3.4" });
  const q = (h.dbQueries as any[]).find((x) => x.kind === "insert");
  assert.deepEqual(q.tables, ["coachingAuditLogTable"]);
  assert.deepEqual(q.values, { workspaceId: 1, actorUserId: 101, action: "x.y", entity: "e", entityId: 5, meta: { a: 1 }, ip: "1.2.3.4" });
});
