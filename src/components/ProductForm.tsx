"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  Trash2,
  Save,
  Loader2,
  Sparkles,
  ArrowLeft,
  FolderPlus,
  Calculator,
  Scale,
  TrendingUp,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import MultiImageUploader from "@/components/MultiImageUploader";
import CategorySelectOptions from "@/components/CategorySelectOptions";
import {
  getParentCategories,
  isCategoryOrParentSub200g,
} from "@/lib/category-utils";
import {
  saveProductAction,
  getLatestProductAndCategoriesAction,
} from "@/app/actions/product";
import { createCategoryAction } from "@/app/actions/categories";
import { Category, Product } from "@/types/database";
import {
  DEFAULT_RATE_PER_KG,
  DEFAULT_PROXY_COST_PER_KG,
  DEFAULT_YUAN_MULTIPLIER,
  DEFAULT_CALC_WEIGHT_GRAMS,
  MIN_CHARGEABLE_KG,
  getPublicAttributes,
  extractJastipCalcMeta,
  extractSpecWeightGrams,
  computeJastipFinalPrice,
} from "@/lib/jastip-calc";
import { formatIDR, slugify } from "@/lib/utils";

const formSchema = z.object({
  name: z.string().min(2, "Nama produk minimal 2 karakter"),
  slug: z.string().min(2, "Slug wajib diisi"),
  source_url: z.string().optional().default(""),
  category_id: z.string().nullable().optional(),
  price: z.coerce.number().min(0, "Harga tidak boleh negatif"),
  status: z.enum(["published", "draft"]),
  description: z.string().default(""),
  attributes: z.array(
    z.object({
      key: z.string().min(1, "Nama atribut wajib diisi"),
      value: z.string().min(1, "Nilai atribut wajib diisi"),
    })
  ),
  images: z
    .array(
      z.object({
        image_url: z.string().url(),
        is_primary: z.boolean(),
        order_index: z.number(),
      })
    )
    .min(1, "Minimal unggah 1 foto produk"),
});

type ProductFormValues = z.infer<typeof formSchema>;

interface ProductFormProps {
  initialData?: Product | null;
  categories: Category[];
}

function mapProductToFormValues(product: Product): ProductFormValues {
  const sortedImages =
    product.product_images
      ?.slice()
      .sort((a, b) => a.order_index - b.order_index)
      .map((img, idx) => ({
        image_url: img.image_url,
        is_primary: img.is_primary,
        order_index: idx,
      })) || [];

  const publicAttrs = getPublicAttributes(product.attributes);

  const calcMeta = extractJastipCalcMeta(product);

  return {
    name: product.name || "",
    slug: product.slug || "",
    source_url: product.source_url || calcMeta.sourceUrl || "",
    category_id: product.category_id || "",
    price: Number(product.price ?? 44000),
    status: product.status || "published",
    description: product.description || "",
    attributes: publicAttrs,
    images: sortedImages,
  };
}

export default function ProductForm({
  initialData,
  categories: initialCategories,
}: ProductFormProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [serverError, setServerError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryParentId, setNewCategoryParentId] = useState<string>("");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);

  const initialCalcMeta = extractJastipCalcMeta(initialData);

  // State Kalkulator Otomatis Jastip (Berat, Kurs Yuan & Harga)
  const [useAutoCalc, setUseAutoCalc] = useState<boolean>(() =>
    initialData
      ? initialCalcMeta.yuanPrice > 0
        ? initialCalcMeta.useAutoCalc
        : false
      : true
  );
  const [weightGrams, setWeightGrams] = useState<number>(
    () => initialCalcMeta.weightGrams
  );
  const [ratePerKg, setRatePerKg] = useState<number>(
    () => initialCalcMeta.ratePerKg
  );
  const [yuanPrice, setYuanPrice] = useState<number>(
    () => initialCalcMeta.yuanPrice
  );
  const [yuanMultiplier, setYuanMultiplier] = useState<number>(
    () => initialCalcMeta.yuanMultiplier
  );
  const [baseItemPrice, setBaseItemPrice] = useState<number>(() =>
    Math.round(initialCalcMeta.yuanPrice * initialCalcMeta.yuanMultiplier)
  );

  const defaultValues: ProductFormValues = initialData
    ? mapProductToFormValues(initialData)
    : {
        name: "",
        slug: "",
        source_url: "",
        category_id: "",
        price: 220000,
        status: "published",
        description: "",
        attributes: [{ key: "Weight", value: "" }],
        images: [],
      };

  const lastSnapshotRef = useRef<string>(
    initialData ? JSON.stringify(initialData) : ""
  );

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues,
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "attributes",
  });

  /**
   * Fungsi sinkronisasi real-time:
   * Mengambil data terbaru dari Supabase agar jika User 1 baru saja menambah/mengedit
   * produk atau kategori, User 2 langsung mendapatkan perubahan terakhir tersebut.
   */
  const syncLatestFromServer = useCallback(
    async (forceOverwrite = false) => {
      setIsSyncing(true);
      try {
        const res = await getLatestProductAndCategoriesAction(initialData?.id);
        if (!res.success || !res.data) return;

        // 1. Selalu perbarui daftar kategori terbaru
        setCategories(res.data.categories);

        // 2. Jika sedang di halaman Edit Produk, cek apakah ada perubahan terbaru di DB
        if (initialData?.id && res.data.product) {
          const freshFormValues = mapProductToFormValues(res.data.product);
          const freshSnapshot = JSON.stringify(res.data.product);

          if (forceOverwrite || freshSnapshot !== lastSnapshotRef.current) {
            lastSnapshotRef.current = freshSnapshot;
            reset(freshFormValues, {
              keepDirtyValues: !forceOverwrite,
            });
            const freshMeta = extractJastipCalcMeta(res.data.product);
            setUseAutoCalc(
              freshMeta.yuanPrice > 0 ? freshMeta.useAutoCalc : false
            );
            setWeightGrams(freshMeta.weightGrams);
            setRatePerKg(freshMeta.ratePerKg);
            setYuanPrice(freshMeta.yuanPrice);
            setYuanMultiplier(freshMeta.yuanMultiplier);
            setBaseItemPrice(
              Math.round(freshMeta.yuanPrice * freshMeta.yuanMultiplier)
            );
            if (!forceOverwrite) {
              setSyncNotice(
                "Data telah disinkronkan dengan perubahan terbaru dari database."
              );
              setTimeout(() => setSyncNotice(null), 4000);
            }
          }
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [initialData?.id, reset]
  );

  // Jalankan sinkronisasi saat halaman pertama kali dibuka, saat kembali ke tab browser,
  // dan polling ringan setiap 5 detik untuk kolaborasi multi-user
  useEffect(() => {
    syncLatestFromServer(true);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        syncLatestFromServer(false);
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncLatestFromServer(false);
      }
    }, 5000);

    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      clearInterval(interval);
    };
  }, [syncLatestFromServer]);

  const watchedCategoryId = watch("category_id");
  const isFoodCategory = isCategoryOrParentSub200g(
    categories,
    watchedCategoryId
  );

  // Jika produk baru beralih ke kategori Food, default-kan berat ke 0 gram jika sebelumnya masih 1.000 gram default tas
  const prevCategoryRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (
      !initialData?.id &&
      isFoodCategory &&
      prevCategoryRef.current !== watchedCategoryId
    ) {
      if (weightGrams === DEFAULT_CALC_WEIGHT_GRAMS) {
        setWeightGrams(0);
      }
    }
    prevCategoryRef.current = watchedCategoryId;
  }, [initialData?.id, isFoodCategory, watchedCategoryId, weightGrams]);

  // Rumus Perhitungan Jastip:
  // Kategori Umum (Tas/Sepatu): Berat dikenakan = max(berat_kg, 0.2 kg)
  // Kategori Food / Makanan: Tanpa batas min 200g (proporsional per gram, atau 0 kg jika berat 0)
  const {
    actualKg,
    chargeableKg,
    isMinWeightApplied,
    shippingCost: weightCostBuyer,
    shippingMargin: estimatedMargin,
    finalPrice: calculatedTotalPrice,
  } = computeJastipFinalPrice(
    {
      weightGrams,
      yuanPrice,
      yuanMultiplier,
      ratePerKg,
    },
    { allowSub200g: isFoodCategory }
  );

  // Sinkronkan hasil kalkulasi ke field `price` secara otomatis (tanpa mengubah field spesifikasi Weight)
  useEffect(() => {
    if (!useAutoCalc) return;
    setValue("price", calculatedTotalPrice, { shouldValidate: true });
  }, [useAutoCalc, calculatedTotalPrice, setValue]);

  const watchedName = watch("name");
  const watchedAttributes = watch("attributes");
  const liveActualWeightGrams = extractSpecWeightGrams(watchedAttributes);

  const handleAutoSlug = () => {
    if (watchedName) {
      setValue("slug", slugify(watchedName), { shouldValidate: true });
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) return;
    setIsCreatingCategory(true);
    const res = await createCategoryAction(
      newCategoryName,
      newCategoryParentId || null
    );
    setIsCreatingCategory(false);

    if (res.success && res.data) {
      const created: Category = {
        ...res.data,
        created_at: new Date().toISOString(),
      };
      setCategories((prev) => [...prev, created]);
      setValue("category_id", created.id);
      setNewCategoryName("");
      setNewCategoryParentId("");
      setShowNewCategoryInput(false);
    } else {
      alert(res.error || "Gagal membuat kategori.");
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    setServerError(null);

    const actualWeightGrams = extractSpecWeightGrams(values.attributes);

    const response = await saveProductAction({
      id: initialData?.id,
      ...values,
      actual_weight_grams: actualWeightGrams,
      weight_grams: weightGrams,
      yuan_price: yuanPrice,
      yuan_multiplier: yuanMultiplier,
      rate_per_kg: ratePerKg,
      use_auto_calc: useAutoCalc,
      attributes: getPublicAttributes(values.attributes),
      category_id: values.category_id || null,
    });

    if (!response.success) {
      setServerError(response.error || "Gagal menyimpan produk.");
      return;
    }

    if (typeof window !== "undefined" && response.data?.id) {
      sessionStorage.setItem("fp_admin_last_edited_id", response.data.id);
    }

    router.push("/admin");
    router.refresh();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Bar Sinkronisasi Multi-User */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>
            Sinkronisasi Multi-Admin Aktif (otomatis memuat perubahan terbaru)
          </span>
        </div>
        <button
          type="button"
          onClick={() => syncLatestFromServer(true)}
          disabled={isSyncing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isSyncing ? "animate-spin" : ""}`}
          />
          Muat Ulang Data Terbaru
        </button>
      </div>

      {syncNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          {syncNotice}
        </div>
      )}

      {serverError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Kolom Kiri (2/3): Informasi Dasar, Spesifikasi Dinamis, Deskripsi */}
        <div className="space-y-6 lg:col-span-2">
          {/* Card Info Dasar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Informasi Produk
            </h2>

            {/* Nama Produk */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Nama Produk <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Contoh: Sepatu Sneakers Limited Edition"
                {...register("name", {
                  onChange: (e) => {
                    if (!initialData) {
                      setValue("slug", slugify(e.target.value), {
                        shouldValidate: true,
                      });
                    }
                  },
                })}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.name.message}
                </p>
              )}
            </div>

            {/* Slug URL */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Slug URL <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleAutoSlug}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate dari Nama
                </button>
              </div>
              <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 px-3.5">
                <span className="text-xs text-slate-400 select-none">
                  /product/
                </span>
                <input
                  type="text"
                  placeholder="sepatu-sneakers-limited-edition"
                  {...register("slug")}
                  className="w-full bg-transparent px-2 py-2.5 text-sm text-slate-900 focus:outline-none"
                />
              </div>
              {errors.slug && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.slug.message}
                </p>
              )}
            </div>

            {/* Link Sumber Barang (Khusus Internal Admin) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Link Sumber Barang / Supplier{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (Khusus Catatan Internal Admin)
                  </span>
                </label>
              </div>
              <input
                type="text"
                placeholder="Contoh: https://item.taobao.com/item.htm?id=... atau tautan supplier"
                {...register("source_url")}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 placeholder:text-slate-400"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Tautan ini tidak akan tampil ke pembeli di katalog publik, hanya untuk memudahkan admin memesan barang kembali.
              </p>
            </div>

            {/* Deskripsi Produk */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Deskripsi Lengkap
              </label>
              <textarea
                rows={5}
                placeholder="Tuliskan deskripsi detail produk, estimasi PO/Jastip, ukuran, atau catatan pemesanan..."
                {...register("description")}
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          {/* Card Dynamic Specification Builder */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Spesifikasi Produk (Atribut Dinamis)
                </h2>
                <p className="text-xs text-slate-500">
                  Isi spesifikasi produk secara manual (misalnya Weight aktual
                  barang).
                </p>
              </div>
              <button
                type="button"
                onClick={() => append({ key: "", value: "" })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" />
                Tambah Baris
              </button>
            </div>

            {fields.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                Belum ada spesifikasi produk. Klik &ldquo;Tambah Baris&rdquo; untuk
                menambahkan.
              </div>
            ) : (
              <div className="space-y-3">
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="flex items-start gap-3 rounded-xl bg-slate-50/70 p-2.5"
                  >
                    <div className="flex-1">
                      <input
                        type="text"
                        placeholder="Label (mis: Weight)"
                        {...register(`attributes.${index}.key`)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      {errors.attributes?.[index]?.key && (
                        <p className="mt-1 text-[11px] text-red-600">
                          {errors.attributes[index]?.key?.message}
                        </p>
                      )}
                    </div>
                    <div className="flex-1">
                      <input
                        type="text"
                        placeholder="Nilai (mis: 500 gram)"
                        {...register(`attributes.${index}.value`)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      {errors.attributes?.[index]?.value && (
                        <p className="mt-1 text-[11px] text-red-600">
                          {errors.attributes[index]?.value?.message}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      title="Hapus baris spesifikasi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card Multi-Image Uploader */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Galeri Foto Produk <span className="text-red-500">*</span>
              </h2>
              <p className="text-xs text-slate-500">
                Unggah satu atau beberapa foto produk. Klik &ldquo;Set Cover&rdquo; untuk
                memilih foto utama katalog.
              </p>
            </div>

            <Controller
              control={control}
              name="images"
              render={({ field }) => (
                <MultiImageUploader
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.images?.message}
                />
              )}
            />
          </div>
        </div>

        {/* Kolom Kanan (1/3): Kalkulator Berat Jastip, Harga, Kategori & Tombol Simpan */}
        <div className="space-y-6">
          {/* KALKULATOR OTOMATIS JASTIP & BERAT */}
          <div className="rounded-2xl border border-sky-200 bg-gradient-to-b from-sky-50/70 to-white p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white">
                  <Calculator className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Kalkulator Jastip (Per KG)
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {isFoodCategory
                      ? "Rumus Food: berat (kg) × Tarif/kg (Tanpa min. 200g)"
                      : "Rumus: max(berat, 0,2 kg) × Tarif/kg"}
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={useAutoCalc}
                  onChange={(e) => setUseAutoCalc(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                />
                Otomatis
              </label>
            </div>

            {useAutoCalc && (
              <div className="space-y-4 pt-1">
                {/* 1. Input Berat Tagihan Jastip (Gram) — Default 1000g (1 kg) atau 0g untuk Food */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Berat Tagihan (Gram)
                    </label>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700">
                      <Scale className="h-3 w-3" />
                      Dikenakan:{" "}
                      <strong>
                        {chargeableKg.toLocaleString("id-ID")} kg
                      </strong>
                      {isFoodCategory ? (
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          Food: Murni per Gram
                        </span>
                      ) : (
                        isMinWeightApplied && " (Min 200gr)"
                      )}
                    </span>
                  </div>
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3.5 focus-within:border-sky-600">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={weightGrams}
                      onChange={(e) => setWeightGrams(Number(e.target.value))}
                      placeholder={isFoodCategory ? "0 (isi jika sudah ditimbang)" : "Contoh: 1000"}
                      className="w-full bg-transparent py-2 text-sm font-semibold text-slate-900 focus:outline-none"
                    />
                    <span className="text-xs font-medium text-slate-400">
                      gram
                    </span>
                  </div>

                  {/* Preset Cepat Berat Sesuai Kategori */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(isFoodCategory
                      ? [
                          { label: "0 gr (Belum Tahu)", val: 0 },
                          { label: "50 gr", val: 50 },
                          { label: "100 gr", val: 100 },
                          { label: "150 gr", val: 150 },
                          { label: "200 gr", val: 200 },
                          { label: "500 gr", val: 500 },
                        ]
                      : [
                          { label: "0 gr (Harga Riil)", val: 0 },
                          { label: "200 gr", val: 200 },
                          { label: "500 gr", val: 500 },
                          { label: "1 kg", val: 1000 },
                          { label: "2,5 kg", val: 2500 },
                          { label: "5 kg", val: 5000 },
                        ]
                    ).map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setWeightGrams(preset.val)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          weightGrams === preset.val
                            ? "bg-sky-600 text-white shadow-2xs"
                            : "border border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-700"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {weightGrams === 0 ? (
                      <span className="font-semibold text-amber-800">
                        ⚡ Berat 0 gr: Ongkir Rp 0. Harga jual dihitung murni Harga Yuan &times; Kurs (Harga Riil).
                      </span>
                    ) : isFoodCategory ? (
                      <>
                        Kategori <strong className="text-amber-700">Food / Snack</strong>: Tidak
                        ada batas min. 200g. Jika berat belum jelas, isi{" "}
                        <strong className="text-slate-700">0 gr</strong> (ongkir Rp 0, harga =
                        Yuan &times; Kurs).
                      </>
                    ) : (
                      <>
                        Berat Riil (Spesifikasi{" "}
                        <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px]">
                          Weight
                        </code>
                        ):{" "}
                        <strong className="text-slate-700">
                          {liveActualWeightGrams > 0
                            ? `${liveActualWeightGrams.toLocaleString("id-ID")} gr`
                            : "Belum diisi"}
                        </strong>{" "}
                        &bull; Default tagihan tas:{" "}
                        <strong className="text-sky-700">1.000 gr (1 kg)</strong>
                      </>
                    )}
                  </p>
                </div>

                {/* 2. Input Harga Yuan (¥) & Faktor Pengali Kurs (Default 2800) */}
                <div className="rounded-xl border border-sky-200/70 bg-sky-50/40 p-3 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Harga Yuan (&yen;)
                      </label>
                      <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-sky-600">
                        <span className="text-xs font-semibold text-slate-400">
                          &yen;
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={yuanPrice || ""}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            setYuanPrice(val);
                            setBaseItemPrice(
                              Math.round(val * (Number(yuanMultiplier) || 0))
                            );
                          }}
                          placeholder="Mis: 211"
                          className="w-full bg-transparent px-2 py-2 text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          Pengali Kurs
                        </label>
                        {yuanMultiplier !== DEFAULT_YUAN_MULTIPLIER && (
                          <button
                            type="button"
                            onClick={() => {
                              setYuanMultiplier(DEFAULT_YUAN_MULTIPLIER);
                              setBaseItemPrice(
                                Math.round(
                                  (Number(yuanPrice) || 0) *
                                    DEFAULT_YUAN_MULTIPLIER
                                )
                              );
                            }}
                            className="text-[10px] font-semibold text-sky-600 hover:underline"
                          >
                            Reset 2800
                          </button>
                        )}
                      </div>
                      <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 focus-within:border-sky-600">
                        <span className="text-xs font-medium text-slate-400">
                          &times;
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={yuanMultiplier}
                          onChange={(e) => {
                            const mult = Number(e.target.value) || 0;
                            setYuanMultiplier(mult);
                            setBaseItemPrice(
                              Math.round((Number(yuanPrice) || 0) * mult)
                            );
                          }}
                          placeholder="2800"
                          className="w-full bg-transparent px-1.5 py-2 text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Hasil Konversi ke Harga Barang Dasar (Rp) — otomatis (disabled) */}
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">
                        Harga Barang Dasar (Rp)
                      </label>
                      {yuanPrice > 0 && (
                        <span className="text-[11px] font-medium text-sky-700">
                          &yen;{yuanPrice.toLocaleString("id-ID")} &times;{" "}
                          {yuanMultiplier.toLocaleString("id-ID")}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 px-3.5">
                      <span className="text-xs font-medium text-slate-400">
                        Rp
                      </span>
                      <input
                        type="text"
                        disabled
                        readOnly
                        value={
                          Number(baseItemPrice || 0).toLocaleString("id-ID")
                        }
                        placeholder="0"
                        className="w-full cursor-not-allowed bg-transparent px-2 py-2 text-sm font-semibold text-slate-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Tarif Jastip per KG (Default Rp 220.000/kg) */}
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Tarif Jastip per KG
                    </label>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRatePerKg(220000)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          ratePerKg === 220000
                            ? "bg-sky-100 text-sky-800"
                            : "text-slate-400 hover:text-slate-700"
                        }`}
                      >
                        220rb (Standar)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRatePerKg(240000)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          ratePerKg === 240000
                            ? "bg-sky-100 text-sky-800"
                            : "text-slate-400 hover:text-slate-700"
                        }`}
                      >
                        240rb (Margin Sehat)
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3.5 focus-within:border-sky-600">
                    <span className="text-xs font-medium text-slate-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={ratePerKg}
                      onChange={(e) => setRatePerKg(Number(e.target.value))}
                      className="w-full bg-transparent px-2 py-2 text-sm text-slate-900 focus:outline-none"
                    />
                    <span className="text-xs text-slate-400">/kg</span>
                  </div>
                </div>

                {/* Ringkasan Hitungan & Estimasi Untung */}
                <div className="rounded-xl border border-sky-200/80 bg-white p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      Biaya Berat ({chargeableKg.toLocaleString("id-ID")} kg &times;{" "}
                      {formatIDR(ratePerKg)})
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatIDR(weightCostBuyer)}
                    </span>
                  </div>

                  {baseItemPrice > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Harga Barang Dasar</span>
                      <span className="font-semibold text-slate-900">
                        {formatIDR(baseItemPrice)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-emerald-700">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Est. Untung Berat (vs Proxy 200rb/kg)
                    </span>
                    <span className="font-bold">
                      +{formatIDR(estimatedMargin)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Publikasi & Harga Final
            </h2>

            {/* Harga Jual Final (IDR) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Harga Jual Final (IDR) <span className="text-red-500">*</span>
                </label>
                {useAutoCalc && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                    Terisi Otomatis
                  </span>
                )}
              </div>
              <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3.5 focus-within:border-slate-900">
                <span className="text-sm font-medium text-slate-400">Rp</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="44000"
                  {...register("price", {
                    onChange: () => {
                      // Jika admin mengetik langsung di kolom harga final, matikan auto-override
                      setUseAutoCalc(false);
                    },
                  })}
                  className="w-full bg-transparent px-2.5 py-2.5 text-base font-bold text-slate-900 focus:outline-none"
                />
              </div>
              {errors.price && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.price.message}
                </p>
              )}
            </div>

            {/* Status Produk */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Status Katalog
              </label>
              <select
                {...register("status")}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="published">Published (Tampil di Publik)</option>
                <option value="draft">Draft (Disembunyikan)</option>
              </select>
            </div>

            {/* Kategori Dropdown + Tambah Kategori Cepat */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Kategori
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewCategoryInput((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  Kategori Baru
                </button>
              </div>

              <select
                {...register("category_id")}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">-- Tanpa Kategori --</option>
                <CategorySelectOptions
                  categories={categories}
                  selectedCategoryId={watchedCategoryId}
                />
              </select>

              {showNewCategoryInput && (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {newCategoryParentId ? "Sub-Kategori" : "Kategori Utama"}
                    </span>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setNewCategoryParentId("")}
                        className={`rounded-md px-2 py-0.5 transition ${
                          !newCategoryParentId
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Utama
                      </button>
                      <button
                        type="button"
                        disabled={getParentCategories(categories).length === 0}
                        onClick={() => {
                          const parents = getParentCategories(categories);
                          if (!newCategoryParentId && parents[0]) {
                            setNewCategoryParentId(parents[0].id);
                          }
                        }}
                        className={`rounded-md px-2 py-0.5 transition disabled:cursor-not-allowed disabled:opacity-40 ${
                          newCategoryParentId
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        Sub-Kategori
                      </button>
                    </div>
                  </div>

                  {newCategoryParentId && (
                    <select
                      value={newCategoryParentId}
                      onChange={(e) => setNewCategoryParentId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                    >
                      {getParentCategories(categories).map((parent) => (
                        <option key={parent.id} value={parent.id}>
                          Induk: {parent.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder={
                        newCategoryParentId
                          ? "Nama sub-kategori..."
                          : "Nama kategori..."
                      }
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isCreatingCategory || !newCategoryName.trim()}
                      onClick={handleCreateCategory}
                      className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isCreatingCategory ? "..." : "Tambah"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <hr className="border-slate-200" />

            {/* Action Buttons */}
            <div className="flex flex-col gap-2.5">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Menyimpan Produk...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    {initialData ? "Simpan Perubahan" : "Terbitkan Produk"}
                  </>
                )}
              </button>

              <Link
                href="/admin"
                prefetch={false}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Batal & Kembali
              </Link>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
