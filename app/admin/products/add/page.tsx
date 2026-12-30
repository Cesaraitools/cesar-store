"use client";
import { prepareProductFile } from "@/lib/prepare-product-file";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductVariantsEditor } from "@/components/admin/ProductVariantsEditor";
import { createSafeUUID } from "@/lib/safe-uuid";
import type { ProductVariant, ProductVariantOption } from "@/types/product";

export default function AddProductPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [form, setForm] = useState({
    id: "",
    nameAr: "",
    nameEn: "",
    descriptionAr: "",
    descriptionEn: "",
    brand: "",
    manufacturer: "",
    mpn: "",
    gtin: "",
    model: "",
    price: "",
    stock: "",
    category: "",
    images: [] as string[],
    active: true,
    low_stock_threshold: "",
    variantOptions: [] as ProductVariantOption[],
    variants: [] as ProductVariant[],
  });

  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/categories", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        const activeCategories = data
          .filter((c: { category: string; active: boolean }) => c.active)
          .map((c: { category: string }) => c.category);
        setCategories(activeCategories);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    const val = type === "checkbox" ? (e.target as HTMLInputElement).checked : value;
    setForm((prev) => ({ ...prev, [name]: val }));
  };

  // Upload product images and keep the returned URLs in form state.
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    setUploadError(null);

    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];

        const formData = new FormData();
        formData.append("file", await prepareProductFile(file));
        formData.append("type", "product");

        const res = await fetch("/api/upload", {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || "Upload failed");
        }

        const data = await res.json();
        console.log("UPLOAD RESPONSE:", data);
        uploadedUrls.push(data.url);
      }

      setForm((prev) => ({
        ...prev,
        images: [...prev.images, ...uploadedUrls],
      }));
      setPreviews((prev) => [...prev, ...uploadedUrls]);

    } catch (err: any) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const removeImage = (index: number) => {
    setForm((prev) => ({
      ...prev,
      images: prev.images.filter((_, imageIndex) => imageIndex !== index),
    }));

    setPreviews((prev) => prev.filter((_, imageIndex) => imageIndex !== index));
  };

  const makePrimaryImage = (index: number) => {
    if (index <= 0) return;

    setForm((prev) => {
      const nextImages = [...prev.images];
      const [selectedImage] = nextImages.splice(index, 1);

      if (!selectedImage) {
        return prev;
      }

      nextImages.unshift(selectedImage);

      return {
        ...prev,
        images: nextImages,
      };
    });

    setPreviews((prev) => {
      const nextPreviews = [...prev];
      const [selectedPreview] = nextPreviews.splice(index, 1);

      if (!selectedPreview) {
        return prev;
      }

      nextPreviews.unshift(selectedPreview);
      return nextPreviews;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      if (!form.category) {
        setError("القسم مطلوب");
        setSaving(false);
        return;
      }

      if (uploading) {
        setError("انتظر حتى ينتهي رفع الصور");
        setSaving(false);
        return;
      }

      if (!form.images || form.images.length === 0) {
       console.error("NO IMAGES FOUND AT SUBMIT:", form.images);
       setError("يجب رفع صورة واحدة على الأقل");
       setSaving(false);
      return;
      }

      const cleanProduct: any = {
        id: form.id?.trim() || createSafeUUID(),

        name: {
          ar: form.nameAr,
          en: form.nameEn,
        },

        description: {
          ar: form.descriptionAr,
          en: form.descriptionEn,
        },

        brand: form.brand,
        manufacturer: form.manufacturer,
        mpn: form.mpn,
        gtin: form.gtin,
        model: form.model,

        price: parseFloat(form.price) || 0,
        stock: parseInt(form.stock) || 0,
        low_stock_threshold:
  form.low_stock_threshold === ""
    ? 10
    : parseInt(form.low_stock_threshold),
        category: form.category,
        images: form.images,
        active: form.active,
        variantOptions: form.variantOptions,
        variants: form.variants,
      };

      console.log("SENDING:", cleanProduct);

      const res = await fetch("/api/products", {
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(cleanProduct),
});

      if (!res) {
      throw new Error("Request failed to send");
    }

      const result = await res.json();

     if (!res.ok) {
     console.error("API ERROR:", result);
     throw new Error(result.error || "حدث خطأ أثناء حفظ المنتج");
    }

    console.log("SUCCESS ADD:", result);

    // Give Supabase a moment before returning to the list.
    await new Promise((resolve) => setTimeout(resolve, 500));

   router.push("/admin/products");
     router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto" dir="rtl">
      <h1 className="text-2xl font-bold mb-6">إضافة منتج جديد</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white p-6 rounded-lg shadow">
        <div>
          <label className="block text-sm mb-1 font-bold">كود المنتج (اختياري)</label>
          <input
            type="text"
            name="id"
            value={form.id}
            onChange={handleChange}
            placeholder="مثال: CAR-123"
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-sm mb-1 font-bold">القسم</label>
          <select
            name="category"
            required
            value={form.category}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          >
            <option value="">اختر القسم</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm mb-1 font-bold">اسم المنتج (عربي)</label>
          <input
            type="text"
            name="nameAr"
            required
            value={form.nameAr}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-sm mb-1 font-bold">اسم المنتج (إنجليزي)</label>
          <input
            type="text"
            name="nameEn"
            required
            value={form.nameEn}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div className="md:col-span-2 rounded-lg border bg-gray-50 p-4">
          <h2 className="mb-1 font-bold">بيانات المنتج للتسوق ومحركات البحث</h2>
          <p className="mb-4 text-xs text-gray-600">
            أدخل البيانات المؤكدة فقط. اترك الحقل فارغًا إذا لم تكن المعلومة موجودة على المنتج أو لدى المورد.
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="block text-sm mb-1 font-bold">العلامة التجارية</label>
              <input
                type="text"
                name="brand"
                value={form.brand}
                onChange={handleChange}
                maxLength={160}
                className="w-full rounded border px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 font-bold">الشركة المصنّعة</label>
              <input
                type="text"
                name="manufacturer"
                value={form.manufacturer}
                onChange={handleChange}
                maxLength={160}
                className="w-full rounded border px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 font-bold">رقم جزء المصنع (MPN)</label>
              <input
                type="text"
                name="mpn"
                value={form.mpn}
                onChange={handleChange}
                maxLength={160}
                className="w-full rounded border px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 font-bold">الباركود العالمي (GTIN)</label>
              <input
                type="text"
                name="gtin"
                value={form.gtin}
                onChange={handleChange}
                inputMode="numeric"
                maxLength={17}
                placeholder="8 أو 12 أو 13 أو 14 رقمًا"
                className="w-full rounded border px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 font-bold">الموديل</label>
              <input
                type="text"
                name="model"
                value={form.model}
                onChange={handleChange}
                maxLength={160}
                className="w-full rounded border px-3 py-2"
              />
            </div>
          </div>
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm mb-1 font-bold">الوصف (عربي)</label>
          <textarea
            name="descriptionAr"
            rows={3}
            value={form.descriptionAr}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div className="md:col-span-2">
          <label className="block text-sm mb-1 font-bold">الوصف (إنجليزي)</label>
          <textarea
            name="descriptionEn"
            rows={3}
            value={form.descriptionEn}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-sm mb-1 font-bold">السعر</label>
          <input
            type="number"
            name="price"
            required
            value={form.price}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>

        <div>
          <label className="block text-sm mb-1 font-bold">الكمية المتوفرة</label>
          <input
            type="number"
            name="stock"
            required
            value={form.stock}
            onChange={handleChange}
            className="w-full rounded border px-3 py-2"
          />
        </div>
        <div>
  <label className="block text-sm mb-1 font-bold">
    حد التنبيه (Low Stock)
  </label>
  <input
    type="number"
    name="low_stock_threshold"
    value={form.low_stock_threshold}
    onChange={handleChange}
    placeholder="مثلاً 10"
    className="w-full rounded border px-3 py-2"
  />
</div>
        <div className="md:col-span-2">
          <label className="block text-sm mb-1 font-bold">صور المنتج</label>
          <input
            type="file"
            multiple
            accept="image/*"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex flex-wrap gap-3 mb-3">
            {previews.map((src, i) => (
              <div key={`${src}-${i}`} className="relative">
                <button
                  type="button"
                  onClick={() => makePrimaryImage(i)}
                  className={`overflow-hidden rounded border-2 ${
                    i === 0 ? "border-black" : "border-gray-200"
                  }`}
                  title={i === 0 ? "Main image" : "Set as main image"}
                >
                  <img src={src} alt="" className="w-20 h-20 object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => removeImage(i)}
                  className="absolute -top-2 -left-2 h-6 w-6 rounded-full bg-black text-xs text-white"
                  aria-label="Remove image"
                >
                  x
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-20 h-20 border-2 border-dashed flex items-center justify-center rounded hover:bg-gray-50"
            >
              {uploading ? "..." : "+"}
            </button>
          </div>
          {previews.length > 0 && (
            <p className="mb-2 text-xs text-gray-500">
              أول صورة ستظهر كصورة رئيسية في المتجر. اضغط على أي صورة لجعلها الأولى.
            </p>
          )}
          {uploadError && <p className="text-red-500 text-xs font-bold">{uploadError}</p>}
        </div>

        <ProductVariantsEditor
          options={form.variantOptions}
          variants={form.variants}
          onChange={({ options, variants }) =>
            setForm((prev) => ({
              ...prev,
              variantOptions: options,
              variants,
            }))
          }
        />

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            name="active"
            id="active"
            checked={form.active}
            onChange={handleChange}
          />
          <label htmlFor="active" className="text-sm font-bold">تفعيل المنتج في المتجر</label>
        </div>

        {error && <div className="md:col-span-2 text-red-500 text-sm font-bold bg-red-50 p-3 rounded">{error}</div>}

        <div className="md:col-span-2 flex justify-end gap-3 mt-4 border-t pt-4">
          <Link
            href="/admin/products"
            className="rounded-md border px-6 py-2 text-sm font-bold hover:bg-gray-50"
          >
            إلغاء
          </Link>
          <button
            type="submit"
            disabled={saving || uploading}
            className="rounded-md bg-black px-8 py-2 text-sm font-bold text-white disabled:opacity-50 shadow-sm"
          >
            {saving ? "جاري الحفظ..." : "حفظ المنتج"}
          </button>
        </div>
      </form>
    </div>
  );
}
