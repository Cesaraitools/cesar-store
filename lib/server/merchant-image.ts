import { getSafeImage } from "@/lib/image-safe";
import approvedMerchantMap from "@/lib/approved-merchant-image-map.json";

// Generated, externally verified images only. Keep the original catalog image as
// the safe default and keep Merchant resolution corrections separate from lighter UI delivery.
export function getMerchantFeedImage(source?: string): string {
  const original = getSafeImage(source);
  const map: Record<string, string> = approvedMerchantMap;
  if (!Object.prototype.hasOwnProperty.call(map, original)) return original;
  const candidate = map[original];
  if (typeof candidate !== "string") return original;
  try {
    if (original.startsWith("/") && !original.startsWith("//")) {
      return /^\/image-optimized\/(?:merchant-500-v1\/)?[a-f0-9]{32}\.webp$/.test(candidate)
        ? candidate : original;
    }
    const before = new URL(original);
    const after = new URL(candidate);
    if (before.protocol !== "https:" || after.protocol !== "https:" || before.origin !== after.origin ||
        before.username || before.password || after.username || after.password || after.search || after.hash ||
        !before.pathname.startsWith("/storage/v1/object/public/upload/product/") ||
        !/^\/storage\/v1\/object\/public\/upload\/product\/(?:optimized-v1|merchant-500-v1)\/[a-f0-9]{32}\.webp$/.test(after.pathname)) return original;
    return candidate;
  } catch {
    return original;
  }
}
