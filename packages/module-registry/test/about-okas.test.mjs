import test from "node:test";
import assert from "node:assert/strict";
import { aboutDocument, aboutBody, getLandingContent, landingIds } from "../src/landing.mjs";
import { ABOUT_CHAPTERS, aboutChaptersFor, hasAboutChapters } from "../src/about-chapters.mjs";

const okas = () => aboutDocument(getLandingContent("okas"), { origin: "https://okass.ayzen.tech" });
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("okas about page: twelve chapters, twelve nav entries, stable anchors", () => {
  const set = aboutChaptersFor("okas");
  assert.ok(set, "okas ships a chapter set");
  assert.equal(set.chapters.length, 12, "twelve chapters");
  assert.equal(new Set(set.chapters.map((c) => c.id)).size, 12, "chapter anchors are unique");
  const h = okas();
  for (const ch of set.chapters) {
    assert.match(h, new RegExp(`<section class="ab-ch[^"]*" id="${ch.id}"`), `section for ${ch.id}`);
    assert.match(h, new RegExp(`<a href="#${ch.id}"`), `nav link for ${ch.id}`);
    assert.ok(h.includes(`>${ch.title}</h2>`), `heading for ${ch.id}`);
  }
});

test("okas about page: single h1, chapter nav, logo in header and footer", () => {
  const h = okas();
  assert.equal((h.match(/<h1[ >]/g) || []).length, 1, "exactly one h1");
  assert.equal((h.match(/aria-label="About chapters"/g) || []).length, 1, "one chapter nav");
  assert.match(h, /\.ab-rail\{[^}]*position:sticky/, "chapter rail is sticky on desktop");
  assert.equal((h.match(/class="ab-mark"/g) || []).length, 2, "logo mark in header and footer");
  assert.match(h, /<header class="ab-h">[\s\S]*?OKAS[\s\S]*?<\/header>/, "wordmark in the header");
  assert.match(h, /<footer class="ab-f">[\s\S]*?<\/footer>/, "footer present");
});

test("okas about page: SEO head, canonical, OG/Twitter and breadcrumb", () => {
  const h = okas();
  assert.match(h, /<link rel="canonical" href="https:\/\/okass\.ayzen\.tech\/about" \/>/);
  assert.equal((h.match(/rel="canonical"/g) || []).length, 1);
  assert.match(h, /<meta property="og:image" content="https:\/\/okass\.ayzen\.tech\/og\/okas\.png" \/>/);
  assert.match(h, /<meta name="twitter:card" content="summary_large_image" \/>/);
  assert.match(h, /<meta property="og:type" content="article" \/>/);
  const title = h.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(title.length >= 10 && title.length <= 70, `title length ${title.length}`);
  const desc = h.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(desc.length >= 80 && desc.length <= 300, `description length ${desc.length}`);
  assert.match(h, /"@type":"BreadcrumbList"/);
  assert.match(h, /"@type":"WebPage"/);
});

test("okas about page: FAQPage JSON-LD matches the visible FAQ exactly", () => {
  const h = okas();
  const ld = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1].replace(/\\u003c/g, "<"));
  const faq = ld["@graph"].find((n) => n["@type"] === "FAQPage");
  const visible = [...h.matchAll(/<details><summary>([^<]*)<\/summary><p>([^<]*)<\/p><\/details>/g)];
  assert.equal(visible.length, faq.mainEntity.length, "details count equals mainEntity count");
  assert.ok(visible.length >= 8, "at least eight questions");
  for (let i = 0; i < visible.length; i++) {
    assert.equal(visible[i][1], faq.mainEntity[i].name);
    assert.equal(visible[i][2], faq.mainEntity[i].acceptedAnswer.text);
  }
  const app = ld["@graph"].find((n) => n["@type"] === "SoftwareApplication");
  assert.ok(app.featureList.length >= 4, "featureList has at least four entries");
});

test("okas about page: required sections, pricing band, no executable script or stylesheet", () => {
  const h = okas();
  for (const s of ["What is OKAS", "Features", "OKAS in detail", "How OKAS works", "Limits and honest notes", "Pricing", "Frequently asked questions"]) {
    assert.ok(text(h).includes(s), `section: ${s}`);
  }
  assert.match(h, /<h2 id="ab-pricing">Pricing<\/h2>/);
  assert.match(h, /href="\/register"/);
  assert.match(h, /href="\/login"/);
  assert.ok(!/<script(?![^>]*application\/ld\+json)/.test(h), "no executable script");
  assert.ok(!/<link rel="stylesheet"/.test(h), "no stylesheet");
  assert.ok(!/<img\s/.test(h), "no image tags: the logo is inline SVG");
  assert.ok(!/https?:\/\/(?!okass\.ayzen\.tech|ayzen\.tech)/.test(text(h)), "no off-site links");
});

test("other modules keep the shared about template", () => {
  for (const id of landingIds()) {
    if (id === "okas") continue;
    assert.equal(hasAboutChapters(id), false, `${id} has no chapter set`);
    const h = aboutDocument(getLandingContent(id));
    assert.match(h, /<h2 id="ab-what">What is /, `${id} uses the default sections`);
    assert.equal((h.match(/<h1[ >]/g) || []).length, 1, `${id}: one h1`);
    assert.equal((h.match(/rel="canonical"/g) || []).length, 1, `${id}: one canonical`);
    assert.ok(!/ab-rail/.test(h), `${id}: no chapter rail`);
  }
  assert.deepEqual(Object.keys(ABOUT_CHAPTERS), ["okas"], "only okas ships chapters");
});

test("about body is pure: same input, same output, no network or time dependency", () => {
  const c = getLandingContent("okas");
  assert.equal(aboutBody(c), aboutBody(c));
  const h = aboutDocument(c);
  assert.ok(!/fetch\(|XMLHttpRequest|import\(|Date\.now|Math\.random/.test(h), "static output");
});
