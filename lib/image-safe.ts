// lib/image-safe.ts

import approvedImageMap from "./approved-image-delivery-map.json";

const PLACEHOLDER = "/placeholder.png";

export function getSafeImage(src?: string): string {
  if (!src || typeof src !== "string") return PLACEHOLDER;

  const trimmed = src.trim();

  // 🔥 FIX: السماح بأي URL http/https
  if (trimmed.startsWith("http")) return trimmed;

  // 🔥 حماية فقط للحالات الواضحة جدًا
  if (trimmed === "" || trimmed === "undefined" || trimmed === "null") {
    return PLACEHOLDER;
  }

  return trimmed;
}

export function getOptimizedDeliveryImage(
  src?: string,
  _width: 160 | 520 | 1200 = 520
): string {
  const original = getSafeImage(src);
  // Activate only verified pre-generated files. Never invoke Vercel image transforms.
  const map: Record<string, string> = approvedImageMap;
  const local = /^\/(?!\/)[^?#\\]+$/.test(original);
  const base = "https://bdmumdbykzbozgkxtsmk.supabase.co/storage/v1/object/public/upload/";
  if (!local && (!original.startsWith(base) || !/^(product|category)\/[^?#\\]+$/.test(original.slice(base.length)))) return original;
  const key = _width + ":" + original;
  const target = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : map[original];
  if (typeof target !== "string" || !target.endsWith(".webp") || /[?#\\%]|\.\./.test(target)) return original;
  if (local) return target.startsWith("/image-optimized/") ? target : original;
  const folder = original.slice(base.length).split("/")[0];
  return target.startsWith(base + folder + "/optimized-v1/") ? target : original;
}

export function recoverDeliveryImage(image: HTMLImageElement, src?: string) {
  const current = image.getAttribute("src");
  if (current === PLACEHOLDER) return;
  const original = getSafeImage(src);
  image.removeAttribute("srcset");
  image.setAttribute("src", current === original ? PLACEHOLDER : original);
}
