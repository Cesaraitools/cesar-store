import { createClient } from "@supabase/supabase-js";
import { normalizeImagesArray } from "@/lib/image-normalizer";
import {
  normalizeProductVariantOptions,
  normalizeProductVariants,
} from "@/lib/product-variants";
import { cleanOptionalProductField, normalizeGtin } from "@/lib/product-identifiers";
import type { Product } from "@/types/product";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);
// GET /api/products/[id]
export async function GET(
  _request: Request,
  { params: routeParams }: { params: Promise<{ id: string }> }
) {
  const params = await routeParams;
  try {
   const { data: product, error } = await supabase
  .from("products")
  .select("*")
  .eq("id", params.id)
  .is("deleted_at", null)
  .eq("is_active", true)
  .gt("stock", 0)
  .single();
  if (error || !product) {
      return Response.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }

    const variantOptions = normalizeProductVariantOptions(
      product.variant_options_json
    );

    return Response.json({
      id: product.id,
      name: {
        ar: product.name_ar || "",
        en: product.name_en || product.name_ar || "",
      },
      description: {
        ar: product.description_ar || "",
        en: product.description_en || product.description_ar || "",
      },
      price: product.price ?? 0,
      category: product.category,
      images: normalizeImagesArray(
        Array.isArray(product.images_json) && product.images_json.length
          ? product.images_json
          : product.image_url
          ? [product.image_url]
          : []
      ),
      brand: cleanOptionalProductField(product.brand),
      manufacturer: cleanOptionalProductField(product.manufacturer),
      mpn: cleanOptionalProductField(product.mpn),
      gtin: normalizeGtin(product.gtin),
      model: cleanOptionalProductField(product.model),
      stock: product.stock ?? 0,
      active: product.is_active ?? true,
      low_stock_threshold:
        typeof product.low_stock_threshold === "number"
          ? product.low_stock_threshold
          : 10,
      variantOptions,
      variants: normalizeProductVariants(product.variants_json, variantOptions),
      createdAt: product.created_at,
      updatedAt: product.updated_at,
    });
  } catch (error) {
    return Response.json(
      { error: "Failed to fetch product" },
      { status: 500 }
    );
  }
}
