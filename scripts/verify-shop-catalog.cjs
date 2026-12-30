// Run with node scripts/verify-shop-catalog.cjs. No env file, database or network.
const assert = require("node:assert/strict");
require("ts-node").register({
  transpileOnly: true,
  compilerOptions: { module: "CommonJS", moduleResolution: "node", jsx: "react-jsx" },
});
require("tsconfig-paths").register({
  baseUrl: require("node:path").resolve(__dirname, ".."),
  paths: { "@/*": ["./*"] },
});
const { renderToStaticMarkup } = require("react-dom/server");
const { createElement } = require("react");

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://shop-test.invalid";
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "mock-public-key";
let displayed;
function mock(path, exports) {
  const id = require.resolve(path);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
mock("@/context/LanguageContext", { useLanguage: () => ({ lang: "ar" }) });
mock("@/context/StoreMaintenanceContext", { useStoreMaintenance: () => ({ isMaintenanceActive: false }) });
mock("@/components/product/ProductGrid", ({ products }) => { displayed = products; return null; });
mock("@/components/promo/ShopSidePromoSlider", () => null);

const products = Array.from({ length: 1003 }, (_, i) => ({
  id: String(i).padStart(4, "0"), name_ar: "منتج " + i, name_en: "Item " + i,
  description_ar: "وصف", description_en: "Description", price: "12.75",
  category: "equipment", stock: 15, is_active: true, low_stock_threshold: 7,
  created_at: "2026-09-01", updated_at: "2026-09-02",
  images_json: ["/first.jpg", "/second.jpg"], image_url: "/first.jpg",
  variants_json: [], variant_options_json: [],
}));
const target = products[1002];
Object.assign(target, {
  name_ar: "بلاك أودور", name_en: "Black Odor BO-12", category: "air-fresheners",
  variant_options_json: [{ id: "scent", name: { ar: "رائحة", en: "Scent" },
    values: ["Mango", "Peach", "Rose", "Mint"].map(id => ({ id, label: { ar: id, en: id } })) }],
  variants_json: ["Mango", "Peach", "Rose", "Mint"].map((scent, i) => ({
    selections: { scent }, price: [41, 57, 5, 95][i], stock: [2, 4, 0, 20][i], active: i !== 3,
  })),
});
const categories = ["equipment", "air-fresheners"].map((category, order) => ({
  id: String(order), category, order, active: true, ar: { title: category }, en: { title: category },
}));
const offsets = [];
let cap = 400;
let catalog = products;
global.fetch = async (input, init) => {
  const url = new URL(input);
  assert.equal(url.origin, "https://shop-test.invalid");
  assert.equal(init.method, "GET");
  const q = url.searchParams;
  const isProducts = url.pathname.endsWith("/products");
  const selected = q.get("select").split(",");
  const offset = Number(q.get("offset"));
  const count = new Headers(init.headers).get("prefer")?.includes("count=exact");
  let rows = isProducts ? catalog : categories;
  if (isProducts) {
    assert.equal(q.get("deleted_at"), "is.null");
    assert.equal(q.get("is_active"), "eq.true");
    assert.equal(q.get("stock"), "gt.0");
    if (q.has("id")) {
      rows = rows.filter(row => q.get("id").includes(row.id));
    } else {
      offsets.push(offset);
      assert.equal(q.get("order"), "updated_at.desc,id.asc");
      assert.ok(selected.includes("cover:images_json->>0"));
      assert.ok(!selected.some(name => ["*", "images_json", "image_url", "brand"].includes(name)));
      assert.equal(Boolean(count), offset === 0);
    }
  } else {
    assert.equal(q.get("active"), "eq.true");
    assert.equal(q.get("order"), "order.asc,id.asc");
    assert.ok(!selected.includes("image") && !selected.includes("*"));
  }
  const batch = rows.slice(offset, offset + Math.min(cap, Number(q.get("limit")) || cap));
  const body = batch.map(row => Object.fromEntries(selected.map(name =>
    name === "cover:images_json->>0" ? ["cover", row.images_json[0] ?? null] : [name, row[name]]
  )));
  return Response.json(body, { headers: {
    "content-range": offset + "-" + (offset + batch.length - 1) + "/" + (count ? rows.length : "*"),
  } });
};

async function run() {
  const shop = require("../app/shop/page").default;
  const { type, props } = await shop({ searchParams: {} });
  const cards = props.initialProducts;
  assert.deepEqual(offsets, [0, 400, 800]);
  assert.deepEqual(cards.map(p => p.id), catalog.map(p => p.id));
  assert.deepEqual(props.initialCategories, categories);
  const card = cards[1002];
  assert.deepEqual(card.images, ["/first.jpg"]);
  assert.equal(card.hasVariants, true);
  assert.deepEqual([card.price, card.stock, card.low_stock_threshold], [12.75, 15, 7]);
  assert.deepEqual([card.minimumPrice, card.maximumPrice, card.variantStock], [41, 57, 6]);
  function displayedIds(searchParams) {
    displayed = [];
    renderToStaticMarkup(createElement(type, { ...props, searchParams }));
    return displayed.map(p => p.id);
  }
  assert.equal(displayedIds({}).length, 24);
  for (const search of ["بلاك اودور", "BO-12", "Mango"]) {
    assert.deepEqual(displayedIds({ search }), [target.id]);
  }
  assert.deepEqual(displayedIds({ category: "air-freshener" }), [target.id]);
  assert.deepEqual(displayedIds({ search: "BO-12", category: "equipment" }), []);
  offsets.length = 0;
  cap = 1000;
  catalog = products.slice(0, 262);
  catalog[0].images_json = [];
  catalog[0].image_url = "/legacy.jpg";
  catalog[1].images_json = ["", "/usable.jpg"];
  catalog[1].price = "21.25";
  const fresh = (await shop({ searchParams: {} })).props.initialProducts;
  assert.deepEqual(offsets, [0]);
  assert.deepEqual(fresh[0].images, ["/legacy.jpg"]);
  assert.deepEqual(fresh[1].images, ["/usable.jpg"]);
  assert.equal(fresh[1].price, 21.25);
  console.log("PASS shop: 1003 rows at cap 400, bilingual search, categories, prices, variants, 262 rows, legacy covers");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
