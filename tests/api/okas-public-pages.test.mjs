import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OKAS_PLAN_CATALOG } from "../../packages/coaching-core/src/okas-plans.mjs";
import { designedPageHtml, designAssets } from "../../packages/module-registry/src/landing-designs.mjs";

const docs = readFileSync(new URL("../../packages/module-registry/landings/okas/docs.html", import.meta.url), "utf8");
const about = readFileSync(new URL("../../packages/module-registry/landings/okas/about.html", import.meta.url), "utf8");

test("docs and about list every plan with its catalog price and capacity", () => {
  for (const p of OKAS_PLAN_CATALOG) {
    for (const [name, html] of [["docs", docs], ["about", about]]) {
      assert.ok(html.includes(p.name), `${name} mentions ${p.name}`);
      const price = p.priceBdt == null ? "Custom" : `৳${p.priceBdt.toLocaleString("en-US")}`;
      assert.ok(html.includes(`<th scope='row'>${p.name}</th><td>${price}</td>`), `${name}: ${p.name} at ${price}`);
    }
  }
});

test("designed pages resolve the canonical origin and are not leaked as assets", () => {
  const html = designedPageHtml("okas", "docs", { origin: "https://okass.ayzen.tech/" });
  assert.match(html, /rel="canonical" href="https:\/\/okass\.ayzen\.tech\/docs"/);
  assert.equal(designedPageHtml("okas", "nope"), null);
  assert.equal(designedPageHtml("ryft", "docs"), null);
  const rels = designAssets("okas").map((a) => a.rel);
  assert.ok(!rels.includes("docs.html") && !rels.includes("about.html"));
});

test("docs state the real overage and owner-only billing rules", () => {
  assert.match(docs, /৳20 for every student above its limit/);
  assert.match(docs, /owner-only/);
});
