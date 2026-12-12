/**
 * Structural regression tests for how user- and attacker-supplied attachments
 * are served back.
 *
 * The bugs these lock down (both were live on main):
 *
 *   1. GET /finance/entries/:id/attachments/:attachmentId?raw=1 streamed the
 *      stored bytes with `Content-Disposition: inline` and a Content-Type read
 *      straight out of the DB. An uploaded text/html or image/svg+xml attachment
 *      therefore executed as a document on the API origin.
 *
 *   2. GET .../ayzen-mailbox attachments used `attachment` but built the header
 *      by stripping double quotes only — a CR/LF or a non-ASCII name still went
 *      into the header verbatim, and the content type was still caller-controlled.
 *
 * The behaviour itself is unit-tested in download-disposition.test.ts. These
 * assertions exist because the route bodies cannot be reached without a live
 * Postgres, so without them a refactor could silently reintroduce `inline`
 * without any test going red.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const api = resolve(here, "..");
const read = (p: string) => readFileSync(resolve(api, p), "utf8");

const finance = read("routes/finance.ts");
const mailbox = read("routes/ayzen-mailbox.ts");

/**
 * The `?raw=1` serving block of a route file with comments stripped, or "" when
 * it is gone. Comments are removed so the assertions below test code, not prose
 * (the explanatory comments legitimately contain the words "inline" and
 * "contentType").
 */
function rawServeBlock(src: string): string {
  const start = src.indexOf('req.query.raw === "1"');
  if (start === -1) return "";
  // The block ends at the first `return;` after it, plus a little slack.
  const end = src.indexOf("return;", start);
  const raw = end === -1 ? src.slice(start) : src.slice(start, end + "return;".length);
  return raw
    .split("\n")
    .filter((line) => {
      const t = line.trim();
      return !t.startsWith("//") && !t.startsWith("*") && !t.startsWith("/*");
    })
    .join("\n");
}

test("finance raw attachment serving uses the shared disposition helper", () => {
  const block = rawServeBlock(finance);
  assert.ok(block.length > 0, "finance must still have a ?raw=1 serving path");
  assert.match(block, /attachmentDisposition\(/, "must call attachmentDisposition()");
  assert.match(block, /Content-Disposition["'],\s*disposition\.header/, "must use the helper's header");
  assert.match(block, /Content-Type["'],\s*disposition\.contentType/, "must use the helper's content type");
  assert.match(block, /nosniff/, "raw bytes must be served with nosniff");
});

test("finance raw attachment serving never forces inline or echoes the stored mime type", () => {
  const block = rawServeBlock(finance);
  assert.doesNotMatch(block, /inline/, "inline is what made uploaded HTML/SVG execute");
  // The helper is *given* the stored mime type (that is the point: it decides
  // whether it is safe). What must never happen is passing it straight to the
  // header, which is what the old code did.
  assert.doesNotMatch(
    block,
    /setHeader\(\s*"Content-Type"\s*,\s*row\.mimeType/,
    "the stored mime type must not be used as the response type directly",
  );
  assert.doesNotMatch(block, /fileName\.replace\(/, "filename must not be hand-escaped inline");
});

test("mailbox raw attachment serving uses the shared disposition helper", () => {
  const block = rawServeBlock(mailbox);
  assert.ok(block.length > 0, "mailbox must still have a ?raw=1 serving path");
  assert.match(block, /attachmentDisposition\(/, "must call attachmentDisposition()");
  assert.match(block, /Content-Disposition["'],\s*disposition\.header/);
  assert.match(block, /Content-Type["'],\s*disposition\.contentType/);
  assert.match(block, /nosniff/);
});

test("mailbox raw attachment serving never echoes a sender-controlled header", () => {
  const block = rawServeBlock(mailbox);
  assert.doesNotMatch(
    block,
    /setHeader\(\s*"Content-Type"\s*,\s*content\.contentType/,
    "a mail sender controls this value",
  );
  assert.doesNotMatch(block, /filename\.replace\(/, "quote-stripping is not header sanitisation");
});

test("both route files import the helper from the same module", () => {
  for (const [name, src] of [
    ["finance.ts", finance],
    ["ayzen-mailbox.ts", mailbox],
  ] as const) {
    assert.match(
      src,
      /import \{ attachmentDisposition \} from "\.\.\/lib\/download-disposition"/,
      `${name} must import attachmentDisposition from lib/download-disposition`,
    );
  }
});

test("no route still builds an inline Content-Disposition by hand", () => {
  // Sweeps every route file so a new download endpoint cannot copy the old shape.
  const routes = ["routes/finance.ts", "routes/ayzen-mailbox.ts", "lib/coaching-gateway.ts"];
  for (const rel of routes) {
    const src = read(rel);
    assert.doesNotMatch(
      src,
      /["']inline;\s*filename=/,
      `${rel} still hand-builds an inline Content-Disposition`,
    );
  }
});
