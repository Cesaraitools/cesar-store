const assert = require("node:assert/strict");
const XLSX = require("xlsx");
assert.equal(XLSX.version, "0.20.3");
const product = {
  name_ar: "منتج اختبار ٠١", name_en: "Test 01", description_ar: "وصف عربي",
  description_en: "Test", price: 123.45, stock: 0, category: "00017",
  images: "https://example.invalid/a.webp; https://example.invalid/b.jpg", badge: "", active: true
};
for (const bookType of ["xlsx", "xls"]) {
  const wb = XLSX.utils.book_new();
  const rows = [product, {...product, name_en: "=1+1", stock: 15, active: false}];
  const sheet = XLSX.utils.json_to_sheet(rows, {header:Object.keys(product)});
  XLSX.utils.book_append_sheet(wb,sheet,"products");
  const buf = XLSX.write(wb,{type:"array",bookType,compression:true});
  const result = XLSX.read(buf,{type:"array"}).Sheets.products;
  assert.equal(result.B3.f, undefined);
  assert.deepEqual(XLSX.utils.sheet_to_json(result,{defval:""}),rows);
  console.log("PASS Excel product roundtrip", bookType, XLSX.version);
}
