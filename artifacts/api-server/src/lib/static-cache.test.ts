import assert from "node:assert/strict";
import test from "node:test";
import { staticAssetCacheControl } from "./static-cache";

test("content-hashed build assets are cached for a year", () => {
  for (const p of [
    "/srv/dist/public/assets/index-MpQr53KQ.js",
    "/srv/dist/public/assets/App-CVFvJPrU.js",
    "/srv/dist/public/assets/index-SVTaveML.css",
    "/srv/dist/public/assets/inter-1a2b3c4d.woff2",
  ]) {
    assert.equal(staticAssetCacheControl(p), "public, max-age=31536000, immutable", p);
  }
});

test("the shell must revalidate so deploys are picked up", () => {
  assert.equal(staticAssetCacheControl("/srv/dist/public/index.html"), "public, max-age=0, must-revalidate");
});

test("unhashed public files keep a short cache", () => {
  assert.equal(staticAssetCacheControl("/srv/dist/public/favicon.svg"), "public, max-age=3600");
  assert.equal(staticAssetCacheControl("/srv/dist/public/robots.txt"), "public, max-age=3600");
});
