import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { ensureSerifFontLoaded, SERIF_FONT_HREF, SERIF_FONT_LINK_ID } from "./serif-font";

const here = path.dirname(new URL(import.meta.url).pathname);
const appRoot = path.resolve(here, "../..");

test("index.html keeps fonts off the render path (preload+onload, no blocking link)", () => {
  const html = fs.readFileSync(path.join(appRoot, "index.html"), "utf8");
  assert.match(html, /<link rel="preload" as="style" href="https:\/\/fonts\.googleapis\.com[^"]*" onload=/);
  // The only plain stylesheet link may live inside <noscript> (JS disabled).
  const withoutNoScript = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
  const blocking = withoutNoScript.match(/<link rel="stylesheet"[^>]*fonts\.googleapis\.com/g) ?? [];
  assert.equal(blocking.length, 0, "a plain stylesheet link would block first paint");
});

test("the opt-in serif face is not in the base font request", () => {
  const html = fs.readFileSync(path.join(appRoot, "index.html"), "utf8");
  assert.ok(!html.includes("IBM+Plex+Serif"), "serif faces belong to the lazy serif theme");
  assert.ok(SERIF_FONT_HREF.includes("IBM+Plex+Serif"));
});

test("serif stylesheet is injected once, on demand", () => {
  const created: Array<Record<string, unknown>> = [];
  const added: unknown[] = [];
  const doc = {
    existing: null as unknown,
    getElementById(_id: string) { return this.existing; },
    createElement(_tag: string) { const el: Record<string, unknown> = {}; created.push(el); return el; },
    head: { appendChild(node: unknown) { added.push(node); return node; } },
  };
  assert.equal(ensureSerifFontLoaded(doc as never), true);
  assert.equal(created.length, 1);
  assert.equal(created[0].id, SERIF_FONT_LINK_ID);
  assert.equal(added.length, 1);
  doc.existing = added[0];
  assert.equal(ensureSerifFontLoaded(doc as never), false);
  assert.equal(created.length, 1);
});

test("the PWA manifest the shell links actually exists", () => {
  assert.ok(fs.existsSync(path.join(appRoot, "public", "manifest.json")));
});
