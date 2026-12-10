/**
 * Regression coverage for four Okas bugs fixed on top of PR #67. These are source/structure assertions on purpose: the
 * behaviours they lock (a claim that also moves the invoice, an alert that is not marked sent while held, the privacy
 * list's column, and a workspace-scoped guardian lookup) all live in SQL strings, and a pure decision test for the
 * inbound handler would need a live database. The domain transition is covered behaviourally in
 * packages/coaching-core/test/okas-inbound-claim.test.mjs.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = (rel: string) => readFileSync(join(here, "..", rel), "utf8");

test("bug 1: a whatsapp paid reply writes the claim and the invoice status in one transaction", () => {
  const inbound = src("lib/coaching-inbound.ts");
  // The claim path goes through the domain transition rather than hardcoding "claimed".
  assert.match(inbound, /nextInvoiceStatus\(row\.status, "claim"\)/);
  // The payment insert and the invoice update must both be there.
  assert.match(inbound, /INSERT INTO coaching_payments/);
  assert.match(inbound, /UPDATE coaching_invoices SET status = \$\{next\}/);
  // Same transaction, invoice locked first: two guardians replying at once cannot both claim.
  assert.match(inbound, /db\.transaction\(async \(tx\) => \{/);
  assert.match(inbound, /FOR UPDATE/);
  // Old claims that never moved the invoice are repaired before confirm/reject decides.
  const payments = src("routes/coaching-payments.ts");
  assert.match(payments, /claimDriftedInvoice/);
  assert.match(payments, /await claimDriftedInvoice\(tx, locked\)/);
});

test("bug 2: the alert queue only marks an alert sent when its message will actually go out", () => {
  const messaging = src("lib/coaching-messaging.ts");
  const queue = messaging.slice(
    messaging.indexOf("export async function queueAlertMessages"),
    messaging.indexOf("async function reconcileAlertMessage"),
  );
  // The old code marked `sent` on any returned id, including a held/skipped row.
  assert.match(queue, /if \(out\.status === "queued"\) \{/);
  assert.match(queue, /if \(out\.status === "held"\) continue;/);
  assert.match(queue, /await cancelAlert\(row\.id\)/);
  assert.doesNotMatch(queue, /if \(out\.id\) \{/);
  // A held message can be sent later instead of being swallowed by its dedupe key.
  assert.match(messaging, /async function releaseHeldMessage/);
  assert.match(messaging, /SET status = 'queued'.*status = 'held'/s);
  // And a held row is not billed against the monthly cap twice.
  assert.match(messaging, /AND status IN \('queued', 'sending', 'sent'\)\)::int AS used/);
});

test("bug 2: the messages table accepts the held status the code writes", () => {
  const migration = readFileSync(join(here, "..", "..", "..", "..", "migrations", "150_coaching_messages_held.sql"), "utf8");
  const constraint = migration.slice(migration.indexOf("coaching_messages_status_chk"));
  assert.match(constraint, /CHECK \(status IN \('queued', 'sending', 'sent', 'failed', 'skipped', 'held'\)\)/);
  const boot = src("lib/schema-migrations.ts");
  assert.match(boot, /CHECK \(status IN \('queued', 'sending', 'sent', 'failed', 'skipped', 'held'\)\)/);
});

test("bug 3: the privacy request list selects full_name, scoped to the workspace", () => {
  const queries = src("lib/coaching-privacy-queries.ts");
  assert.match(queries, /s\.full_name AS student_name/);
  assert.doesNotMatch(queries, /s\.name AS student_name/);
  assert.match(queries, /ON s\.id = r\.student_id AND s\.workspace_id = r\.workspace_id/);
  assert.match(queries, /WHERE r\.workspace_id = \$\{workspaceId\}::int/);
  // The route actually calls it, so the broken SQL cannot come back through the handler.
  const route = src("routes/coaching-privacy.ts");
  assert.match(route, /res\.json\(\{ requests: await listDataRequests\(m\.workspaceId\) \}\)/);
});

test("bug 4: the inbound guardian lookup is never a single global first match", () => {
  const inbound = src("lib/coaching-inbound.ts");
  const lookup = inbound.slice(
    inbound.indexOf("export async function findGuardianMatches"),
    inbound.indexOf("/** The earliest invoice still claimable"),
  );
  assert.doesNotMatch(lookup, /LIMIT 1/);
  assert.doesNotMatch(lookup, /ORDER BY g\.id ASC\s*\n\s*LIMIT 1/);
  // The student join is workspace-scoped too, so a phone cannot borrow a name from another workspace.
  assert.match(lookup, /JOIN coaching_students s ON s\.id = g\.student_id AND s\.workspace_id = g\.workspace_id/);
  // Two workspaces behind one number is a refusal, never a pick.
  assert.match(inbound, /if \(workspaces\.length > 1\) return \{ status: "ambiguous_workspace", workspaces \}/);
  assert.match(inbound, /outcome: "ambiguous_workspace"/);
  // Two children on one number with two open invoices is refused as well.
  assert.match(inbound, /if \(invoices\.length > 1\) \{/);
  // Every invoice/guardian write is scoped by workspace.
  assert.match(inbound, /WHERE workspace_id = \$\{workspaceId\}::int AND id = ANY\(\$\{guardianIds\}::int\[\]\)/);
  // The webhook no longer carries its own lookup.
  const route = src("routes/coaching-messages.ts");
  assert.doesNotMatch(route, /ORDER BY g\.id ASC\s*\n\s*LIMIT 1/);
  assert.match(route, /handleInboundMessage\(\{ from: msg\.from, text: msg\.text \}\)/);
});
