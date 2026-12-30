// Offline contract checks for storefront delivery and the original-image fallback.
const assert = require("node:assert/strict");
require("ts-node").register({
  transpileOnly: true,
  compilerOptions: { module: "CommonJS", moduleResolution: "node" },
});
const map = require("../lib/approved-image-delivery-map.json");
const { getOptimizedDeliveryImage, recoverDeliveryImage } = require("../lib/image-safe");
const { images } = require("../next.config.js");
const origin = "https://bdmumdbykzbozgkxtsmk.supabase.co";
const root = origin + "/storage/v1/object/public/upload/";
const hash = "ab".repeat(16);
const cover = root + "product/" + hash + ".jpeg";
const banner = root + "category/normalized-882x360/" + hash + ".webp";
const placeholder = "/placeholder.png";
// Check the declared, host-wide HTTPS pattern without importing Next internals.
const allowed = (src) => {
  const url = new URL(src);
  return images.remotePatterns.some(pattern =>
    pattern.protocol === "https" && url.protocol === "https:" &&
    pattern.hostname === url.hostname && !url.port &&
    !pattern.pathname && !pattern.port && !pattern.search
  );
};
assert(!allowed("https://example.invalid/a.webp"));
assert(!allowed(cover.replace("https:", "http:")));

assert.equal(images.unoptimized, true);

for (const src of [cover, banner, cover.replace(".jpeg", ".png")]) {
  assert(allowed(src));
  for (const width of [160, 520, 1200]) {
    assert.equal(getOptimizedDeliveryImage(src, width), src);
    assert(!getOptimizedDeliveryImage(src, width).includes("/_next/image"));
  }
}
for (const src of [cover.replace("upload/product", "private/docs"),
  cover.replace("public/", "sign/"), cover.replace("bdmumdbykzbozgkxtsmk", "other")]) {
  map[src] = root + "product/optimized-v1/test.webp";
  assert.equal(getOptimizedDeliveryImage(src), src);
}
for (const src of [cover + "?v=1", cover.replace(hash, "mutable"), "/logo.png",
  cover.replace(".jpeg", ".svg"), "https://example.org/external.jpg"]) {
  assert.equal(getOptimizedDeliveryImage(src), src);
}
assert.equal(getOptimizedDeliveryImage(""), placeholder);
for (const src of [cover, "/images/legacy.png"]) {
  const image = {
    src: getOptimizedDeliveryImage(src),
    srcset: "candidate.jpg 2x",
    getAttribute(key) { return this[key]; },
    setAttribute(key, value) { this[key] = value; },
    removeAttribute(key) { delete this[key]; },
  };
  map[src] = src.startsWith("/") ? "/image-optimized/test.webp" : root + "product/optimized-v1/test.webp";
  map["160:" + src] = map[src].replace("test.webp", "small.webp"); assert.equal(getOptimizedDeliveryImage(src, 160), map["160:" + src]); delete map["160:" + src]; image.src = getOptimizedDeliveryImage(src);
  assert.equal(image.src, map[src]);
  recoverDeliveryImage(image, src);
  delete map[src];
  assert.equal(image.src, src);
  recoverDeliveryImage(image, src);
  assert.equal(image.src, placeholder);
  assert.equal(image.srcset, undefined);
  recoverDeliveryImage(image, src);
  assert.equal(image.src, placeholder);
}
console.log("PASS public catalog delivery, width policy, origin restrictions and bounded fallback");
