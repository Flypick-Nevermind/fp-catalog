"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { useForm, useFieldArray, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  Trash2,
  Save,
  Loader2,
  ArrowLeft,
  FolderPlus,
} from "lucide-react";
import Link from "next/link";
import MultiImageUploader from "@/components/molecules/MultiImageUploader";
import CategorySelectOptions from "@/components/atoms/CategorySelectOptions";
import {
  getParentCategories,
  isCategoryOrParentSub200g,
} from "@/lib/category-utils";
import { saveProductAction } from "@/app/actions/product";
import { createCategoryAction } from "@/app/actions/categories";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";
import { PRODUCT_SKU_MAX_LENGTH } from "@/constants/product";
import { ADMIN_LAST_EDITED_ID_KEY } from "@/constants/storage";
import {
  formatIDR,
  generateProductSku,
  isValidProductSku,
  sanitizeProductSkuInput,
  slugify,
} from "@/lib/utils";
import { Category, PriceRule, Product, ProductClass } from "@/types/database";
import {
  buildActiveRulesByClassMap,
  resolveProductMarkupPrice,
} from "@/lib/price-rules-utils";
import {
  DEFAULT_CALC_WEIGHT_GRAMS,
  getPublicAttributes,
  extractJastipCalcMeta,
  extractSpecWeightGrams,
  computeJastipFinalPrice,
} from "@/lib/jastip-calc";

function isEmptyOrZero(val: unknown): boolean {
  if (val === "" || val === null || val === undefined) return true;
  const num = Number(val);
  return !Number.isFinite(num) || num === 0;
}

const formSchema = z.object({
  name: z.string().min(2, "Nama produk minimal 2 karakter"),
  sku: z
    .string()
    .trim()
    .max(PRODUCT_SKU_MAX_LENGTH, `SKU maksimal ${PRODUCT_SKU_MAX_LENGTH} karakter`)
    .refine(
      (val) => isValidProductSku(val),
      `SKU hanya boleh berisi huruf dan angka saja (maks ${PRODUCT_SKU_MAX_LENGTH} karakter)`
    )
    .optional()
    .default(""),
  slug: z.string().optional().default(""),
  source_url: z
    .string()
    .trim()
    .refine(
      (val) => !val || /^https?:\/\/.+/i.test(val),
      "Link Sumber / Referensi harus diawali http:// atau https://"
    )
    .optional()
    .default(""),
  category_id: z.string().nullable().optional(),
  class_id: z.string().nullable().optional(),
  price: z.coerce.number().min(0, "Harga tidak boleh negatif"),
  status: z.enum(["published", "draft"]),
  description: z.string().default(""),
  attributes: z.array(
    z.object({
      key: z.string().min(1, "Nama atribut wajib diisi"),
      value: z.string().min(1, "Nilai atribut wajib diisi"),
    })
  ),
  images: z.array(
    z.object({
      image_url: z.string().url(),
      is_primary: z.boolean(),
      order_index: z.number(),
    })
  ),
});

type ProductFormValues = z.infer<typeof formSchema>;

interface ProductFormProps {
  initialData?: Product | null;
  categories: Category[];
  productClasses?: ProductClass[];
  priceRules?: PriceRule[];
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
    sku: product.sku || "",
    slug: product.slug || "",
    source_url: product.source_url || calcMeta.sourceUrl || "",
    category_id: product.category_id || "",
    class_id: product.class_id || "",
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
  productClasses = [],
  priceRules = [],
}: ProductFormProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [serverError, setServerError] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryParentId, setNewCategoryParentId] = useState<string>("");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);

  const initialCalcMeta = extractJastipCalcMeta(initialData);

  // State Kalkulator Otomatis Jastip dinonaktifkan sementara (gunakan harga riil langsung)
  const [useAutoCalc] = useState<boolean>(false);
  const [weightGrams, setWeightGrams] = useState<number>(0);
  const [ratePerKg] = useState<number>(() => initialCalcMeta.ratePerKg);
  const [yuanPrice, setYuanPrice] = useState<number>(
    () => initialCalcMeta.yuanPrice
  );
  const [cnyInput, setCnyInput] = useState<string>(() =>
    String(initialCalcMeta.yuanPrice || 0)
  );
  const [activeYuanRate, setActiveYuanRate] = useState<number | null>(null);
  const didFetchYuanRateRef = useRef(false);
  const isSlugManuallyEditedRef = useRef(false);
  const cnyInputRef = useRef(cnyInput);
  cnyInputRef.current = cnyInput;
  const [yuanMultiplier] = useState<number>(
    () => initialCalcMeta.yuanMultiplier
  );

  const defaultValues: ProductFormValues = initialData
    ? mapProductToFormValues(initialData)
    : {
        name: "",
        sku: "",
        slug: "",
        source_url: "",
        category_id: "",
        class_id: "",
        price: 0,
        status: "published",
        description: "",
        attributes: [],
        images: [],
      };

  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues,
  });

  // Ambil kurs Yuan aktif sekali saja saat form dimuat
  useEffect(() => {
    if (didFetchYuanRateRef.current) return;
    didFetchYuanRateRef.current = true;
    let isMounted = true;
    fetchPublicActiveYuanRate()
      .then((rate) => {
        if (!isMounted) return;
        if (rate && rate > 0) {
          setActiveYuanRate(rate);
          if (
            !isEmptyOrZero(cnyInputRef.current) &&
            isEmptyOrZero(getValues("price"))
          ) {
            setValue("price", Math.round(Number(cnyInputRef.current) * rate), {
              shouldValidate: true,
            });
          }
        }
      })
      .catch(() => {
        // Abaikan jika gagal mengambil kurs publik
      });
    return () => {
      isMounted = false;
    };
  }, [getValues, setValue]);

  const { fields, append, remove } = useFieldArray({
    control,
    name: "attributes",
  });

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
  const { finalPrice: calculatedTotalPrice } = computeJastipFinalPrice(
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
  const watchedPrice = watch("price");
  const watchedClassId = watch("class_id");

  const classesByIdMap = useMemo(
    () => new Map(productClasses.map((pc) => [pc.id, pc])),
    [productClasses]
  );

  const rulesByClassMap = useMemo(
    () => buildActiveRulesByClassMap(priceRules),
    [priceRules]
  );

  const numericBasePrice = Number(watchedPrice);
  const safeBasePrice =
    Number.isFinite(numericBasePrice) && numericBasePrice >= 0
      ? numericBasePrice
      : 0;

  const markupPreview = useMemo(
    () =>
      resolveProductMarkupPrice(
        {
          price: safeBasePrice,
          display_price: null,
          class_id: watchedClassId || null,
          class_name: null,
        },
        rulesByClassMap,
        classesByIdMap
      ),
    [safeBasePrice, watchedClassId, rulesByClassMap, classesByIdMap]
  );

  const selectedClassRulesCount = watchedClassId
    ? (rulesByClassMap.get(watchedClassId)?.length ?? 0)
    : 0;

  const isCnyFilled = !isEmptyOrZero(cnyInput);
  const isIdrFilled = !isCnyFilled && !isEmptyOrZero(watchedPrice);
  const priceField = register("price");

  const handleCnyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setCnyInput(raw);

    if (isEmptyOrZero(raw)) {
      setYuanPrice(0);
      setValue("price", 0, { shouldValidate: true });
      return;
    }

    const numCny = Number(raw);
    if (Number.isFinite(numCny) && numCny >= 0) {
      setYuanPrice(numCny);
      if (activeYuanRate && activeYuanRate > 0) {
        setValue("price", Math.round(numCny * activeYuanRate), {
          shouldValidate: true,
        });
      }
    }
  };

  const handleAutoSlug = () => {
    if (watchedName) {
      isSlugManuallyEditedRef.current = false;
      setValue("slug", slugify(watchedName), { shouldValidate: true });
    }
  };

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed || isCreatingCategory) return;
    setIsCreatingCategory(true);
    try {
      const res = await createCategoryAction(
        trimmed,
        newCategoryParentId || null
      );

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
        toast.success(`Kategori "${created.name}" berhasil ditambahkan.`);
      } else {
        toast.error(res.error || "Gagal membuat kategori.");
      }
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
    setServerError(null);
    const hasVariants = Boolean(
      initialData?.variants && initialData.variants.length > 0
    );

    if (!hasVariants && values.images.length === 0) {
      setServerError("Minimal unggah 1 foto produk.");
      toast.error("Minimal unggah 1 foto produk.");
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    const actualWeightGrams = extractSpecWeightGrams(values.attributes);
    const submitPrice = isCnyFilled ? 0 : Number(values.price) || 0;
    const submitYuanPrice = isCnyFilled ? Number(cnyInput) || 0 : 0;

    try {
      const response = await saveProductAction({
        id: initialData?.id,
        ...values,
        allow_empty_images: hasVariants,
        price: submitPrice,
        actual_weight_grams: actualWeightGrams,
        weight_grams: weightGrams,
        yuan_price: submitYuanPrice,
        yuan_multiplier: yuanMultiplier,
        rate_per_kg: ratePerKg,
        use_auto_calc: useAutoCalc,
        attributes: getPublicAttributes(values.attributes),
        category_id: values.category_id || null,
        class_id: values.class_id || null,
      });

      if (!response.success) {
        const msg = response.error || "Gagal menyimpan produk.";
        setServerError(msg);
        toast.error(msg);
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return;
      }

      if (typeof window !== "undefined" && response.data?.id) {
        sessionStorage.setItem(ADMIN_LAST_EDITED_ID_KEY, response.data.id);
      }

      toast.success(
        initialData
          ? `Produk "${values.name}" berhasil diperbarui.`
          : `Produk "${values.name}" berhasil ditambahkan.`
      );
      router.push("/admin/products");
      router.refresh();
    } catch {
      const msg = "Terjadi kesalahan saat menyimpan produk. Silakan coba lagi.";
      setServerError(msg);
      toast.error(msg);
    }
  };

  const onInvalid = (fieldErrors: Record<string, unknown>) => {
    const firstKey = Object.keys(fieldErrors)[0];
    const firstErr = firstKey
      ? (fieldErrors[firstKey] as { message?: string } | undefined)
      : undefined;
    const msg =
      firstErr?.message ||
      "Mohon periksa kembali isian form (pastikan nama, harga, dan minimal 1 foto sudah valid).";
    setServerError(msg);
    toast.error(msg);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="space-y-6">
      {serverError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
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
                    if (!initialData && !isSlugManuallyEditedRef.current) {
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
                  Slug URL
                </label>
                <button
                  type="button"
                  onClick={handleAutoSlug}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Auto-generate
                </button>
              </div>
              <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3.5 focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10">
                <span className="text-xs text-slate-400 select-none">
                  /product/
                </span>
                <input
                  type="text"
                  placeholder="otomatis-dari-nama-produk"
                  {...register("slug", {
                    onChange: (e) => {
                      isSlugManuallyEditedRef.current =
                        e.target.value.trim().length > 0;
                    },
                  })}
                  className="w-full bg-transparent px-2 py-2.5 text-sm text-slate-900 focus:outline-none"
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Opsional. Kosongkan untuk generate otomatis dari nama produk
                (jika bentrok akan otomatis menyesuaikan).
              </p>
            </div>

            {/* SKU Produk */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  SKU Produk{" "}
                  <span className="text-xs font-normal text-slate-400">
                    (Opsional, huruf/angka maks 32 karakter)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setValue("sku", generateProductSku(), {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Generate SKU
                </button>
              </div>
              <input
                type="text"
                maxLength={PRODUCT_SKU_MAX_LENGTH}
                placeholder="Contoh: FP001 atau klik Generate SKU"
                {...register("sku", {
                  onChange: (e) => {
                    e.target.value = sanitizeProductSkuInput(e.target.value);
                  },
                })}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 placeholder:font-sans placeholder:text-slate-400"
              />
              {errors.sku && (
                <p className="mt-1 text-xs text-red-600">{errors.sku.message}</p>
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
              {errors.source_url && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.source_url.message}
                </p>
              )}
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
                  Tambahkan spesifikasi produk sesuai kebutuhan (misalnya Bahan,
                  Ukuran, Warna).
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
                        placeholder="Label (mis: Bahan)"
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

        {/* Kolom Kanan (1/3): Harga, Kategori & Tombol Simpan */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <h2 className="text-base font-semibold text-slate-900">
              Publikasi & Harga Final
            </h2>

            {initialData?.variants && initialData.variants.length > 0 && (
              <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-2.5 text-[11px] text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
                Produk ini memiliki <b>{initialData.variants.length} varian</b>{" "}
                di bawah. Harga jual di katalog otomatis mengikuti harga varian
                terendah.
              </div>
            )}

            {/* Harga Jual Final (CNY) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Harga Jual Final (CNY)
                </label>
                {activeYuanRate && (
                  <span className="text-[11px] font-medium text-slate-500">
                    Kurs: {formatIDR(activeYuanRate)}
                  </span>
                )}
              </div>
              <div
                className={`flex items-center rounded-xl border px-3.5 ${
                  isIdrFilled
                    ? "border-slate-200 bg-slate-100"
                    : "border-slate-300 bg-white focus-within:border-slate-900"
                }`}
              >
                <span className="text-sm font-medium text-slate-400">¥</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={cnyInput}
                  onChange={handleCnyChange}
                  readOnly={isIdrFilled}
                  tabIndex={isIdrFilled ? -1 : undefined}
                  aria-disabled={isIdrFilled}
                  className={`w-full bg-transparent px-2.5 py-2.5 text-base font-bold focus:outline-none ${
                    isIdrFilled
                      ? "cursor-not-allowed text-slate-400"
                      : "text-slate-900"
                  }`}
                />
              </div>
            </div>

            {/* Harga Jual Final (IDR) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Harga Jual Final (IDR) <span className="text-red-500">*</span>
                </label>
              </div>
              <div
                className={`flex items-center rounded-xl border px-3.5 ${
                  isCnyFilled
                    ? "border-slate-200 bg-slate-100"
                    : "border-slate-300 bg-white focus-within:border-slate-900"
                }`}
              >
                <span className="text-sm font-medium text-slate-400">Rp</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  placeholder="44000"
                  {...priceField}
                  onChange={(e) => {
                    priceField.onChange(e);
                    if (!isCnyFilled && !isEmptyOrZero(e.target.value)) {
                      setCnyInput("0");
                      setYuanPrice(0);
                    }
                  }}
                  readOnly={isCnyFilled}
                  tabIndex={isCnyFilled ? -1 : undefined}
                  aria-disabled={isCnyFilled}
                  className={`w-full bg-transparent px-2.5 py-2.5 text-base font-bold focus:outline-none ${
                    isCnyFilled
                      ? "cursor-not-allowed text-slate-400"
                      : "text-slate-900"
                  }`}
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
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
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
                            ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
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
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleCreateCategory();
                        }
                      }}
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
                      onClick={() => void handleCreateCategory()}
                      className="shrink-0 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isCreatingCategory ? "..." : "Tambah"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Klasifikasi Produk (Pricing Rules) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700">
                  Klasifikasi Harga (Class)
                </label>
                <Link
                  href="/admin/product-classes"
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Kelola Class
                </Link>
              </div>
              <select
                {...register("class_id")}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">-- Tanpa Klasifikasi (Base apa adanya) --</option>
                {productClasses.map((pc) => (
                  <option key={pc.id} value={pc.id}>
                    {pc.name} ({pc.code})
                  </option>
                ))}
              </select>

              {watchedClassId ? (
                <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Estimasi Harga Tampil
                    </span>
                    <Link
                      href={`/admin/price-rules?class_id=${encodeURIComponent(
                        watchedClassId
                      )}`}
                      className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
                    >
                      Atur Rules
                    </Link>
                  </div>
                  <div
                    className={`mt-1 text-base font-bold ${
                      markupPreview.delta > 0
                        ? "text-emerald-700 dark:text-emerald-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {formatIDR(markupPreview.displayPrice)}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {markupPreview.matchedRule ? (
                      <>
                        Rule: <strong className="text-slate-700">&ldquo;{markupPreview.matchedRule.name}&rdquo;</strong>
                        {markupPreview.delta !== 0 && (
                          <span>
                            {" "}
                            ({markupPreview.delta > 0
                              ? `+${formatIDR(markupPreview.delta)}`
                              : formatIDR(markupPreview.delta)}
                            )
                          </span>
                        )}
                      </>
                    ) : selectedClassRulesCount === 0 ? (
                      "Belum ada rule aktif di class ini — tampil sesuai harga dasar."
                    ) : (
                      "Harga dasar di luar band rule aktif — tampil apa adanya."
                    )}
                  </p>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Tanpa klasifikasi — harga katalog tampil sesuai harga dasar.
                </p>
              )}
            </div>

            <hr className="border-slate-200" />

            {serverError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {serverError}
              </div>
            )}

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
                href="/admin/products"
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
