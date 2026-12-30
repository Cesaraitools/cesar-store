import { normalizeCategory } from "@/lib/category-normalizer";
import { normalizeImagePath, normalizeImagesArray } from "@/lib/image-normalizer";
import { unstable_noStore as noStore } from "next/cache";
import {
  normalizeProductVariantOptions,
  normalizeProductVariants,
} from "@/lib/product-variants";
import { cleanOptionalProductField, normalizeGtin } from "@/lib/product-identifiers";
import { createAnonServerClient } from "@/lib/supabase/runtime";
import type { Product } from "@/types/product";

export type CatalogCategory = {
  id: string;
  image: string;
  category: string;
  en: {
    title: string;
    subtitle: string;
  };
  ar: {
    title: string;
    subtitle: string;
  };
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
};

type ProductRow = {
  id: string;
  name_ar: string | null;
  name_en: string | null;
  description_ar: string | null;
  description_en: string | null;
  price: number | string | null;
  image_url: string | null;
  images_json: unknown;
  brand?: string | null;
  manufacturer?: string | null;
  mpn?: string | null;
  gtin?: string | null;
  model?: string | null;
  stock: number | null;
  category: string | null;
  is_active: boolean | null;
  low_stock_threshold: number | null;
  variant_options_json?: unknown;
  variants_json?: unknown;
  created_at: string | null;
  updated_at: string | null;
};

function toProduct(row: ProductRow): Product {
  const rawImages =
    Array.isArray(row.images_json) && row.images_json.length
      ? row.images_json
      : row.image_url
      ? [row.image_url]
      : [];

  return {
    id: String(row.id),
    name: {
      ar: row.name_ar || "",
      en: row.name_en || row.name_ar || "",
    },
    description: {
      ar: row.description_ar || "",
      en: row.description_en || row.description_ar || "",
    },
    price: Number(row.price ?? 0),
    category: normalizeCategory(row.category || "equipment"),
    images: normalizeImagesArray(rawImages),
    brand: cleanOptionalProductField(row.brand),
    manufacturer: cleanOptionalProductField(row.manufacturer),
    mpn: cleanOptionalProductField(row.mpn),
    gtin: normalizeGtin(row.gtin),
    model: cleanOptionalProductField(row.model),
    stock: Number(row.stock ?? 0),
    active: Boolean(row.is_active ?? true),
    low_stock_threshold:
      typeof row.low_stock_threshold === "number" ? row.low_stock_threshold : 10,
    variantOptions: normalizeProductVariantOptions(row.variant_options_json),
    variants: normalizeProductVariants(
      row.variants_json,
      normalizeProductVariantOptions(row.variant_options_json)
    ),
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

export async function getActiveProducts(limit = 1000) {
  noStore();
  const supabase = createAnonServerClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .is("deleted_at", null)
    .eq("is_active", true)
    .gt("stock", 0)
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) throw error;

  return ((data || []) as ProductRow[]).map(toProduct);
}

export async function getActiveProductById(id: string) {
  noStore();
  const supabase = createAnonServerClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .eq("is_active", true)
    .gt("stock", 0)
    .single();

  if (error || !data) return null;

  return toProduct(data as ProductRow);
}

export async function getActiveCategories() {
  noStore();
  const supabase = createAnonServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .eq("active", true)
    .order("order", { ascending: true });

  if (error) throw error;

  return (data || []) as CatalogCategory[];
}

export type ShopCategory = Pick<CatalogCategory, "id" | "category" | "ar" | "en" | "active" | "order">;

type ShopRow = Omit<ProductRow, "image_url" | "images_json"> & {
  cover: string | null;
};

// The catalog is searched and sorted locally, before the 24-card display limit.
// A range is a transport batch only. PostgREST can cap it below our request.
const SHOP_PAGE_SIZE = 1000;

async function readShopRows<T extends { id: string }>(
  readPage: (offset: number, end: number) => PromiseLike<{
    data: T[] | null;
    error: unknown;
    count: number | null;
  }>
) {
  const rows = new Map<string, T>();
  let offset = 0;
  let total: number | null = null;
  do {
    const { data, error, count } = await readPage(offset, offset + SHOP_PAGE_SIZE - 1);
    if (error) throw error;
    if (!data?.length) break;
    if (offset === 0) total = count;
    // A stock edit can move a record between pages during a request.
    for (const row of data) rows.set(row.id, row);
    offset += data.length;
    if (total === null && data.length < SHOP_PAGE_SIZE) break;
  } while (total === null || offset < total);
  return Array.from(rows.values());
}

export async function getShopProducts() {
  noStore();
  const supabase = createAnonServerClient();
  const rows = await readShopRows<ShopRow>((offset, end) =>
    supabase
      .from("products")
      .select(
        "id,name_ar,name_en,description_ar,description_en,price,category,cover:images_json->>0,stock,is_active,low_stock_threshold,variant_options_json,variants_json,created_at,updated_at",
        offset === 0 ? { count: "exact" } : {}
      )
      .is("deleted_at", null)
      .eq("is_active", true)
      .gt("stock", 0)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(offset, end)
  );

  // Only legacy rows with no usable first image need gallery normalization
  // or image_url. Keep the common path to a single cover URL per product.
  const missing = rows.filter((row) => !normalizeImagePath(row.cover || ""));
  const fallback = new Map<string, Pick<ProductRow, "image_url" | "images_json">>();
  for (let start = 0; start < missing.length; start += 50) {
    const ids = missing.slice(start, start + 50).map((row) => row.id);
    const { data, error } = await supabase
      .from("products")
      .select("id,image_url,images_json")
      .in("id", ids)
      .is("deleted_at", null)
      .eq("is_active", true)
      .gt("stock", 0);
    if (error) throw error;
    for (const row of data || []) fallback.set(row.id, row);
  }
  return rows.map((row) =>
    toProduct({
      ...row,
      image_url: row.cover,
      images_json: null,
      ...fallback.get(row.id),
    })
  );
}

export async function getShopCategories() {
  noStore();
  const supabase = createAnonServerClient();
  return readShopRows<ShopCategory>((offset, end) =>
    supabase
      .from("categories")
      .select("id,category,ar,en,active,order", offset === 0 ? { count: "exact" } : {})
      .eq("active", true)
      .order("order")
      .order("id")
      .range(offset, end)
  );
}
