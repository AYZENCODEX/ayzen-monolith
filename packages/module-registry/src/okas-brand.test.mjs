/**
 * Okass brand coverage: one logo, everywhere Okass appears, and nowhere else.
 *
 * The logo is the supplied brand board rebuilt as two solid planes (charcoal stepped plane + green notched plane)
 * plus the outlined "Okass" wordmark. These checks fail if a surface falls back to the old stroke mark, to the old
 * green gradients, or if the mark leaks onto a module that is not Okass.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OKAS_LOGO_SVG } from "./about-chapters.mjs";
import { aboutDocument, landingDocument, getLandingContent } from "./landing.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.join(here, "..", "..", "..");
const read = (p) => fs.readFileSync(path.join(repo, p), "utf8");

const DARK = "M153 0V24L118 43V70L51 166H0V74Z";
const GREEN = "M138 41H154L237 85V166H195L138 70Z";
/** The retired mark: a stroked book + arrow in green gradients. */
const LEGACY = ["M38 50V138", "#2FB872", "#0E7A4A", "#5FCF2E", "#B8F23C", "abg", "aba"];

test("OKAS_LOGO_SVG is the two-plane mark, not the retired stroke mark", () => {
  const svg = OKAS_LOGO_SVG(30);
  assert.ok(svg.includes(DARK), "charcoal plane missing");
  assert.ok(svg.includes(GREEN), "green plane missing");
  assert.ok(svg.includes("#1F2328") && svg.includes("#17894B"), "board colours missing");
  assert.ok(svg.includes('viewBox="0 0 237 166"'), "mark viewBox");
  for (const bad of LEGACY) assert.ok(!svg.includes(bad), `retired mark residue: ${bad}`);
});

test("the Okass about page carries the new mark in header and footer", () => {
  const doc = aboutDocument(getLandingContent("okas"), { origin: "https://okass.ayzen.tech" });
  const marks = doc.match(/class="ab-mark"/g) || [];
  assert.equal(marks.length, 2, "header + footer marks");
  assert.ok(doc.includes(DARK) && doc.includes(GREEN));
  for (const bad of LEGACY) assert.ok(!doc.includes(bad), `retired mark residue in /about: ${bad}`);
});

test("other modules' about pages do not ship the Okass mark", () => {
  for (const id of ["sylo", "warde"]) {
    const doc = aboutDocument(getLandingContent(id), { origin: `https://${id}.ayzen.tech` });
    assert.ok(!doc.includes(DARK), `${id} about page must not use the Okass mark`);
    assert.ok(!doc.includes("ab-mark"), `${id} about page must not use ab-mark`);
  }
});

test("the Okass landing page header and favicon use the new brand", () => {
  const html = read("packages/module-registry/landings/okas/index.html");
  assert.ok(html.includes("brand-lock"), "header lockup missing");
  assert.ok(html.includes(GREEN), "green plane missing from the landing sprite");
  assert.ok(/rel="icon" href="data:image\/svg\+xml,/.test(html), "favicon");
  assert.ok(html.includes("og:image") && html.includes("twitter:image"), "social metadata");
  for (const bad of ["M38 50V138", "#B8F23C", "0B2A1D'/%3E%3Cg fill='none'"]) {
    assert.ok(!html.includes(bad), `retired mark residue in landing: ${bad}`);
  }
});

test("the Okass sign-in page uses the wordmark lockup", () => {
  const html = read("packages/module-registry/landings/okas/login.html");
  assert.ok(html.includes("zp-lock"), "login lockup missing");
  assert.ok(html.includes(DARK), "mark missing on login");
  assert.ok(!html.includes("M38 50V138"), "retired mark residue on login");
});

test("a module landing that is not Okass keeps its own branding", () => {
  const html = landingDocument(getLandingContent("sylo"), { origin: "https://sylo.ayzen.tech" });
  assert.ok(!html.includes(DARK), "sylo landing must not use the Okass mark");
});

test("the Okass brand assets are shipped on its own host", () => {
  const dir = path.join(repo, "artifacts/ayzen/public/brand");
  for (const f of ["okass-mark.svg", "okass-lockup.svg", "okass-mark-reversed.svg", "okass-lockup-reversed.svg", "okass-icon.svg"]) {
    const svg = fs.readFileSync(path.join(dir, f), "utf8");
    assert.ok(svg.includes(DARK) || svg.includes(DARK), `${f}: charcoal plane`);
    assert.ok(svg.includes(GREEN) || svg.includes("#2A9D5B"), `${f}: green plane`);
  }
  const og = fs.statSync(path.join(repo, "artifacts/ayzen/public/og/okas.png"));
  assert.ok(og.size > 4000, "og:image must be a real render, not the shared placeholder");
});

test("the shells render the mark through the shared component only", () => {
  const logo = read("artifacts/ayzen/src/components/coaching/okas/logo.tsx");
  assert.ok(logo.includes(DARK) && logo.includes(GREEN), "component geometry");
  assert.ok(logo.includes('tone === "reversed"'), "dark-surface variant");
  for (const shell of ["coaching", "student"]) {
    const p = shell === "coaching"
      ? "artifacts/ayzen/src/components/coaching/coaching-shell.tsx"
      : "artifacts/ayzen/src/components/student/student-shell.tsx";
    const src = read(p);
    assert.ok(/from "@\/components\/coaching\/okas\/logo"/.test(src), `${shell} shell imports the shared logo`);
    assert.ok(!src.includes(DARK), `${shell} shell must not inline mark geometry`);
  }
  const admin = read("artifacts/ayzen/src/components/coaching/okas/admin-shell.tsx");
  assert.ok(admin.includes('tone="reversed"'), "admin sidebar/drawer use the reversed variant on dark");
});

test("one lockup canvas everywhere, with room around the artwork", () => {
  const vb = (file) => {
    const m = fs.readFileSync(file, "utf8").match(/viewBox="([^"]+)"/);
    assert.ok(m, `${file}: viewBox`);
    return m[1];
  };
  const asset = path.join(repo, "artifacts/ayzen/public/brand/okass-lockup.svg");
  // 740x214 is the padded canvas: the outlined "s" ends at x=684, so a 644 box clipped it.
  assert.equal(vb(asset), "0 0 740 214", "lockup canvas");
  const logo = read("artifacts/ayzen/src/components/coaching/okas/logo.tsx");
  assert.ok(/const LOCK_W = 740;/.test(logo) && /const LOCK_H = 214;/.test(logo), "component lockup canvas follows the asset");
  assert.ok(/translate\(\$\{LOCK_PAD\}/.test(logo), "component lockup is inset, not edge-to-edge");
  for (const page of ["index.html", "login.html"]) {
    const html = fs.readFileSync(path.join(repo, "packages/module-registry/landings/okas", page), "utf8");
    assert.ok(html.includes('viewBox="0 0 740 214"'), `${page}: padded lockup canvas`);
    assert.ok(!html.includes('viewBox="0 0 644 166"'), `${page}: retired clipped canvas`);
  }
});
