// Admin file picker only. The user's source file stays untouched on disk.
// Never change catalog URLs during reads, and never re-encode an animation.
function hasAnimationOrProfile(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type === "acTL" || type === "iCCP") return true;
    if (type === "IDAT") return false;
    offset += len + 12;
  }
  return true;
}

export async function prepareProductFile(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function" ||
      !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) return file;
  let image: ImageBitmap;
  try { image = await createImageBitmap(file); } catch { return file; }
  try {
    const {width, height} = image;
    if (Math.min(width,height) < 500) {
      throw new Error("اختر صورة منتج أصلية بعرض وارتفاع 500 بكسل على الأقل: " + file.name);
    }
    if (width * height > 5000000 || file.size > 12582912 ||
        !["image/jpeg","image/png"].includes(file.type)) return file;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (file.type === "image/png" && hasAnimationOrProfile(bytes)) return file;
      if (file.type === "image/jpeg" &&
          new TextDecoder("latin1").decode(bytes.subarray(0,65536)).includes("ICC_PROFILE")) return file;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", {willReadFrequently:true});
      if (!ctx) return file;
      ctx.drawImage(image,0,0);
      const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",0.95));
      if (!blob || blob.type !== "image/webp" || blob.size > file.size * 0.95) return file;
      const decoded = await createImageBitmap(blob);
      try {
        if (decoded.width !== width || decoded.height !== height) return file;
        const a = ctx.getImageData(0,0,width,height).data;
        ctx.clearRect(0,0,width,height);
        ctx.drawImage(decoded,0,0);
        const b = ctx.getImageData(0,0,width,height).data;
        let error = 0;
        for (let i=0;i<a.length;i+=4) {
          if (a[i+3] !== b[i+3]) return file;
          for (let j=0;j<3;j++) error += (a[i+j]-b[i+j]) ** 2;
        }
        // Require at least 40 dB RGB PSNR at unchanged dimensions.
        if (error > width * height * 3 * 6.5025) return file;
        return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp",
          {type:"image/webp",lastModified:file.lastModified});
      } finally { decoded.close(); }
    } catch { return file; }
  } finally { image.close(); }
}
