/**
 * Regression tests for how a user-uploaded attachment is served back.
 *
 * The bug this locks down: `GET /finance/entries/:id/attachments/:attachmentId?raw=1`
 * streamed the stored bytes with `Content-Disposition: inline` and a content type
 * read straight out of the DB. Uploading an .html or .svg file and opening it
 * therefore ran attacker script on the API origin, which is the origin that
 * holds the session. The filename also went into the header with only `"`
 * stripped, so a name containing CR/LF or a path separator was reachable.
 *
 * Run: node --test --import tsx src/lib/download-disposition.test.ts
 */

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  attachmentDisposition,
  normalizeMimeType,
  sanitizeDownloadFilename,
} from "./download-disposition";

test("scriptable uploads are forced to download instead of rendering", () => {
  for (const mime of [
    "text/html",
    "text/html; charset=utf-8",
    "image/svg+xml",
    "application/xhtml+xml",
    "application/javascript",
    "text/javascript",
    "application/xml",
  ]) {
    const d = attachmentDisposition(mime, "invoice.html");
    assert.equal(d.inline, false, `${mime} must not be inline`);
    assert.ok(d.header.startsWith("attachment;"), `${mime} must be an attachment`);
  }
});

test("inert types still render inline, so existing PDF/image previews keep working", () => {
  for (const mime of ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"]) {
    const d = attachmentDisposition(mime, "receipt.pdf");
    assert.equal(d.inline, true, `${mime} is inert and may stay inline`);
    assert.ok(d.header.startsWith("inline;"));
  }
});

test("an unknown or missing content type is treated as unsafe", () => {
  for (const mime of [null, undefined, "", "   ", "application/octet-stream"]) {
    const d = attachmentDisposition(mime, "file.bin");
    assert.equal(d.inline, false);
    assert.equal(d.contentType, "application/octet-stream");
  }
});

test("a content type with parameters is normalised before the allowlist check", () => {
  assert.equal(normalizeMimeType("  IMAGE/PNG ; charset=binary "), "image/png");
  assert.equal(attachmentDisposition("  IMAGE/PNG ; charset=binary ", "a.png").inline, true);
});

test("a crafted filename cannot break out of the header", () => {
  const nasty = 'evil\r\nSet-Cookie: admin=1";filename="x.html';
  const d = attachmentDisposition("text/html", nasty);
  assert.equal(/[\r\n]/.test(d.header), false, "no CR/LF may survive into the header");
  assert.equal(d.header.split('"').length, 3, "exactly one quoted filename pair");
  assert.ok(d.header.includes("filename*=UTF-8''"), "RFC 5987 form is present for unicode names");
});

test("path separators are neutralised so a name cannot imply a directory", () => {
  const name = sanitizeDownloadFilename("../../etc/passwd");
  assert.equal(name.includes("/"), false);
  assert.equal(name.includes("\\"), false);
});

test("an empty filename falls back to a fixed name instead of an empty header value", () => {
  assert.equal(sanitizeDownloadFilename(""), "download");
  assert.equal(sanitizeDownloadFilename(null), "download");
  assert.equal(sanitizeDownloadFilename('  ""  ').includes('"'), false);
});

test("a very long filename is bounded", () => {
  const name = sanitizeDownloadFilename(`${"a".repeat(4000)}.pdf`);
  assert.ok(name.length <= 180);
});
