import assert from "node:assert/strict";
import test from "node:test";
import {
  firstLoadHints,
  renderFirstLoadHintTags,
  withBase,
  withoutAlreadyHinted,
} from "./first-load-hints";

const bundle = {
  "assets/index-abc.js": { type: "chunk" as const, fileName: "assets/index-abc.js", isEntry: true, imports: [], dynamicImports: ["assets/App-xyz.js", "assets/posthog-q.js"], viteMetadata: { importedCss: ["assets/index-a.css"] } },
  "assets/App-xyz.js": { type: "chunk" as const, fileName: "assets/App-xyz.js", imports: ["assets/react-vendor-1.js", "assets/charts-1.js"], viteMetadata: { importedCss: ["assets/App-b.css"] } },
  "assets/react-vendor-1.js": { type: "chunk" as const, fileName: "assets/react-vendor-1.js", imports: [] },
  "assets/charts-1.js": { type: "chunk" as const, fileName: "assets/charts-1.js", imports: [] },
  "assets/posthog-q.js": { type: "chunk" as const, fileName: "assets/posthog-q.js", imports: [] },
};

test("preloads the app chunk and its static imports, never analytics", () => {
  const hints = firstLoadHints(bundle);
  assert.deepEqual(hints.modulePreloads, [
    "/assets/App-xyz.js",
    "/assets/react-vendor-1.js",
    "/assets/charts-1.js",
  ]);
  assert.ok(!hints.modulePreloads.some((h) => h.includes("posthog")));
});

test("styles come from the entry and the preloaded app graph", () => {
  assert.deepEqual(firstLoadHints(bundle).styles, ["/assets/index-a.css", "/assets/App-b.css"]);
});

test("missing entry yields no hints instead of throwing", () => {
  assert.deepEqual(firstLoadHints({}), { styles: [], modulePreloads: [] });
});

test("base path is respected and tags carry the app-css id", () => {
  assert.equal(withBase("/", "assets/App-xyz.js"), "/assets/App-xyz.js");
  assert.equal(withBase("/app/", "assets/App-xyz.js"), "/app/assets/App-xyz.js");
  const html = renderFirstLoadHintTags({ styles: ["/a.css"], modulePreloads: ["/a.js"] });
  assert.match(html, /rel="stylesheet" id="app-css" href="\/a\.css"/);
  assert.match(html, /rel="modulepreload" crossorigin href="\/a\.js"/);
});

test("hints already emitted by vite are not duplicated", () => {
  const html = '<link rel="modulepreload" crossorigin href="/assets/react-vendor-1.js">';
  const hints = withoutAlreadyHinted(html, firstLoadHints(bundle));
  assert.deepEqual(hints.modulePreloads, ["/assets/App-xyz.js", "/assets/charts-1.js"]);
  assert.deepEqual(hints.styles, ["/assets/index-a.css", "/assets/App-b.css"]);
});

test("dedupe keeps everything when the head is empty", () => {
  const hints = withoutAlreadyHinted("<head></head>", firstLoadHints(bundle));
  assert.equal(hints.modulePreloads.length, 3);
  assert.equal(hints.styles.length, 2);
});