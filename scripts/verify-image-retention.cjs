// Exercise real product PUT and cleanup with an isolated DB/storage double.
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
require("ts-node").register({transpileOnly:true,compilerOptions:{module:"CommonJS",moduleResolution:"node"}});
const root=path.resolve(__dirname,"..");
const prefix="https://example.supabase.co/storage/v1/object/public/upload/";
const original=prefix+"product/original.png", derivative=prefix+"product/optimized-v1/new.webp";
const files=new Set([original,derivative]), media=new Set(files);
const order={image:original}, cart={image:original}, merchant={image_link:original};
let product={images_json:[original],image_url:original};
let cleanupCalls=0;
const db={
 from(table){
  if(table !== "products") throw Error("Unexpected DB access: "+table);
  return {
   select(){return {eq(){return {single:async()=>({data:structuredClone(product),error:null})}}}},
   update(delta){return {eq:async()=>{product={...product,...delta};return {error:null}}}},
  };
 },
 get storage(){throw Error("Storage must never be accessed by cleanup")}
};
const load=Module._load;
Module._load=function(id,parent,isMain){
 if(id==="@/lib/supabase/runtime") return {createServiceRoleClient:()=>db};
 if(id==="@/lib/admin/permissions") return {requireAdminRole:async()=>({})};
 if(id.startsWith("@/")) return load.call(this,path.join(root,id.slice(2)),parent,isMain);
 return load.call(this,id,parent,isMain);
};
const asset=require("../lib/server/media-assets");
const realCleanup=asset.cleanupUnusedManagedImages;
asset.cleanupUnusedManagedImages=async (...args)=>{cleanupCalls++;return realCleanup(...args)};
const {PUT}=require("../app/api/products/route");
async function edit(images,price){
 const res=await PUT(new Request("http://local.test/api/products",{method:"PUT",body:JSON.stringify({
 id:"test",name:{ar:"test",en:"test"},price,stock:5,active:true,category:"equipment",images
 })}));
 assert.equal(res.status,200);
 assert.deepEqual(await res.json(),{success:true,deletedImages:0});
 assert.deepEqual(product.images_json,images);
 assert.equal(product.image_url,images[0]);
 for(const url of [original,derivative,order.image,cart.image,merchant.image_link]){
  assert(files.has(url));assert(media.has(url));
 }
}
(async()=>{
 await edit([derivative],10);
 await edit([derivative],12);
 await edit([original],12);
 assert.equal(cleanupCalls,3);
 assert.deepEqual(await realCleanup([original,derivative]),{deletedPaths:[]});
 console.log("PASS real PUT: replacement, normal price edit, rollback and retention of both URLs");
})().catch(e=>{console.error(e);process.exitCode=1});
