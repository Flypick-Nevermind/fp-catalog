"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  FolderPlus,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { createCategoryAction } from "@/app/actions/categories";
import { saveProductAction } from "@/app/actions/product";
import CategorySelectOptions from "@/components/atoms/CategorySelectOptions";
import MultiImageUploader, {
  UploadedImageItem,
} from "@/components/molecules/MultiImageUploader";
import { ADMIN_LAST_EDITED_ID_KEY } from "@/constants/storage";
import { getParentCategories } from "@/lib/category-utils";
import {
  buildActiveRulesByClassMap,
  simulateDisplayPrice,
} from "@/lib/price-rules-utils";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";
import {
  cn,
  formatIDR,
  generateProductSku,
  sanitizeProductSkuInput,
  slugify,
} from "@/lib/utils";
import { generateDerivedVariantSku } from "@/lib/variant-utils";
import {
  Category,
  PriceRule,
  Product,
  ProductAttribute,
  ProductClass,
  ProductStatus,
} from "@/types/database";

interface ProductFormProps {
  initialData?: Product | null;
  categories: Category[];
  productClasses?: ProductClass[];
  priceRules?: PriceRule[];
  initialActiveYuanRate?: number | null;
}

type VariantPriceMode = "cny" | "idr";

interface EditableVariantDraft {
  localKey: string;
  id?: string;
  name: string;
  sku: string;
  priceMode: VariantPriceMode;
  cnyInput: string;
  idrInput: string;
  attrs: ProductAttribute[];
  images: UploadedImageItem[];
}

function getVariantSkuPrefix(variants: EditableVariantDraft[]): string {
  const firstSku = sanitizeProductSkuInput(variants[0]?.sku || "").toUpperCase();
  if (!firstSku) return "";
  return firstSku.replace(/V\d+$/i, "") || firstSku;
}

function createInitialVariants(
  initialData?: Product | null
): EditableVariantDraft[] {
  if (!initialData) {
    return [
      {
        localKey: "var-1",
        name: "",
        sku: "",
        priceMode: "cny",
        cnyInput: "",
        idrInput: "",
        attrs: [],
        images: [],
      },
    ];
  }

  const sourceList =
    initialData.variants && initialData.variants.length > 0
      ? initialData.variants
      : initialData.cheapest_variant
        ? [initialData.cheapest_variant]
        : [];

  if (sourceList.length > 0) {
    return sourceList.map((v, idx) => {
      const hasYuan = Boolean(v.yuan_price && Number(v.yuan_price) > 0);
      return {
        localKey: v.id || `var-${idx + 1}`,
        id: v.id || undefined,
        name: v.name || "",
        sku: v.sku || "",
        priceMode: hasYuan ? "cny" : "idr",
        cnyInput: hasYuan ? String(v.yuan_price) : "",
        idrInput: hasYuan ? "" : String(Number(v.price) || ""),
        attrs: (v.attrs || []).map((a) => ({ key: a.key, value: a.value })),
        images: (v.images || [])
          .slice()
          .sort((a, b) => a.order_index - b.order_index)
          .map((img, imgIdx) => ({
            image_url: img.image_url,
            is_primary: Boolean(img.is_primary),
            order_index: imgIdx,
          })),
      };
    });
  }

  // Fallback produk legacy tanpa array variants
  const hasYuan = Boolean(
    initialData.yuan_price && Number(initialData.yuan_price) > 0
  );
  return [
    {
      localKey: "var-legacy-1",
      name: "Standar",
      sku: initialData.sku || "",
      priceMode: hasYuan ? "cny" : "idr",
      cnyInput: hasYuan ? String(initialData.yuan_price) : "",
      idrInput: hasYuan ? "" : String(Number(initialData.price) || ""),
      attrs: (initialData.attributes || []).map((a) => ({
        key: a.key,
        value: a.value,
      })),
      images: (initialData.product_images || [])
        .slice()
        .sort((a, b) => a.order_index - b.order_index)
        .map((img, imgIdx) => ({
          image_url: img.image_url,
          is_primary: Boolean(img.is_primary),
          order_index: imgIdx,
        })),
    },
  ];
}

export default function ProductForm({
  initialData,
  categories: initialCategories,
  productClasses = [],
  priceRules = [],
  initialActiveYuanRate = null,
}: ProductFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialData?.id);

  const [name, setName] = useState(initialData?.name || "");
  const [slug, setSlug] = useState(initialData?.slug || "");
  const [sourceUrl, setSourceUrl] = useState(initialData?.source_url || "");
  const [status, setStatus] = useState<ProductStatus>(
    initialData?.status || "published"
  );
  const [categoryId, setCategoryId] = useState<string>(
    initialData?.category_id || ""
  );
  const [classId, setClassId] = useState<string>(initialData?.class_id || "");

  const [variants, setVariants] = useState<EditableVariantDraft[]>(() =>
    createInitialVariants(initialData)
  );
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>(() => {
    const initial = createInitialVariants(initialData);
    return initial[0] ? { [initial[0].localKey]: true } : {};
  });
  const [focusedVariantKey, setFocusedVariantKey] = useState<string>(() => {
    const initial = createInitialVariants(initialData);
    return initial[0]?.localKey || "";
  });

  const [activeYuanRate, setActiveYuanRate] = useState<number | null>(
    initialActiveYuanRate
  );
  const didFetchYuanRateRef = useRef(false);
  const isSlugManuallyEditedRef = useRef(false);

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [showNewCategoryInput, setShowNewCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryParentId, setNewCategoryParentId] = useState("");
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Isi SKU otomatis varian pertama di client agar bebas hydration mismatch
  useEffect(() => {
    setVariants((prev) => {
      if (prev.length === 0) return prev;
      let changed = false;
      const baseSeed = getVariantSkuPrefix(prev) || generateProductSku();
      const next = prev.map((v, idx) => {
        if (v.sku.trim()) return v;
        changed = true;
        return {
          ...v,
          sku: generateDerivedVariantSku(
            baseSeed,
            prev.slice(0, idx),
            v.id
          ),
        };
      });
      return changed ? next : prev;
    });
  }, []);

  // Ambil kurs Yuan aktif
  useEffect(() => {
    if (didFetchYuanRateRef.current || activeYuanRate) return;
    didFetchYuanRateRef.current = true;
    let mounted = true;
    fetchPublicActiveYuanRate()
      .then((rate) => {
        if (mounted && rate && rate > 0) {
          setActiveYuanRate(rate);
        }
      })
      .catch(() => {
        // Abaikan jika gagal mengambil kurs
      });
    return () => {
      mounted = false;
    };
  }, [activeYuanRate]);

  const rulesByClassMap = useMemo(
    () => buildActiveRulesByClassMap(priceRules),
    [priceRules]
  );

  const selectedClassRules = useMemo(
    () => (classId ? rulesByClassMap.get(classId) || [] : []),
    [classId, rulesByClassMap]
  );

  const computeVariantBaseIdr = (v: EditableVariantDraft): number => {
    if (v.priceMode === "cny") {
      const yuan = Number(v.cnyInput);
      if (!Number.isFinite(yuan) || yuan <= 0 || !activeYuanRate) return 0;
      return Math.round(yuan * activeYuanRate);
    }
    const idr = Number(v.idrInput);
    return Number.isFinite(idr) && idr > 0 ? Math.round(idr) : 0;
  };

  const summaryPreview = useMemo(() => {
    const basePrices = variants
      .map(computeVariantBaseIdr)
      .filter((p) => p > 0);
    if (basePrices.length === 0) {
      return { minBase: 0, minDisplay: 0, hasRange: false };
    }
    const minBase = Math.min(...basePrices);
    const maxBase = Math.max(...basePrices);
    const displayPrices = basePrices.map((bp) =>
      classId ? simulateDisplayPrice(bp, selectedClassRules).out : bp
    );
    const minDisplay = Math.min(...displayPrices);
    return {
      minBase,
      minDisplay,
      hasRange: maxBase > minBase,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variants, classId, selectedClassRules, activeYuanRate]);

  const handleNameChange = (nextName: string) => {
    setName(nextName);
    if (!isEditing && !isSlugManuallyEditedRef.current) {
      setSlug(slugify(nextName));
    }
  };

  const handleAddVariant = () => {
    const newKey = `var-${Date.now()}-${variants.length + 1}`;
    const prefix = getVariantSkuPrefix(variants) || generateProductSku();
    const nextSku = generateDerivedVariantSku(prefix, variants);
    const newVariant: EditableVariantDraft = {
      localKey: newKey,
      name: "",
      sku: nextSku,
      priceMode: activeYuanRate ? "cny" : "idr",
      cnyInput: "",
      idrInput: "",
      attrs: [],
      images: [],
    };
    setVariants((prev) => [...prev, newVariant]);
    setExpandedKeys((prev) => ({ ...prev, [newKey]: true }));
    setFocusedVariantKey(newKey);
  };

  const handleRemoveVariant = (localKey: string) => {
    if (variants.length <= 1) {
      toast.info("Minimal harus terdapat 1 varian produk.");
      return;
    }
    setVariants((prev) => {
      const filtered = prev.filter((v) => v.localKey !== localKey);
      if (focusedVariantKey === localKey && filtered[0]) {
        setFocusedVariantKey(filtered[0].localKey);
      }
      return filtered;
    });
  };

  const updateVariant = (
    localKey: string,
    updater: (prev: EditableVariantDraft) => EditableVariantDraft
  ) => {
    setVariants((prev) =>
      prev.map((v) => (v.localKey === localKey ? updater(v) : v))
    );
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
        setCategoryId(created.id);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setServerError(null);

    if (name.trim().length < 2) {
      const msg = "Nama produk minimal 2 karakter.";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    if (sourceUrl.trim() && !/^https?:\/\/.+/i.test(sourceUrl.trim())) {
      const msg = "Link Sumber / Referensi harus diawali http:// atau https://.";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    if (variants.length === 0) {
      const msg = "Minimal harus ada 1 varian produk.";
      setServerError(msg);
      toast.error(msg);
      return;
    }

    const mappedVariants = [];
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      if (!v.name.trim()) {
        const msg = `Nama varian #${i + 1} wajib diisi.`;
        setServerError(msg);
        toast.error(msg);
        setExpandedKeys((prev) => ({ ...prev, [v.localKey]: true }));
        return;
      }

      const yuanVal = v.priceMode === "cny" ? Number(v.cnyInput) : 0;
      const idrVal = v.priceMode === "idr" ? Number(v.idrInput) : 0;

      if (v.priceMode === "cny" && (!Number.isFinite(yuanVal) || yuanVal <= 0)) {
        const msg = `Harga Yuan (CNY) untuk varian "${v.name}" harus lebih dari 0.`;
        setServerError(msg);
        toast.error(msg);
        setExpandedKeys((prev) => ({ ...prev, [v.localKey]: true }));
        return;
      }
      if (v.priceMode === "idr" && (!Number.isFinite(idrVal) || idrVal <= 0)) {
        const msg = `Harga IDR untuk varian "${v.name}" harus lebih dari 0.`;
        setServerError(msg);
        toast.error(msg);
        setExpandedKeys((prev) => ({ ...prev, [v.localKey]: true }));
        return;
      }

      mappedVariants.push({
        id: v.id,
        name: v.name.trim(),
        sku: v.sku.trim(),
        price: v.priceMode === "idr" ? idrVal : undefined,
        yuan_price: v.priceMode === "cny" ? yuanVal : undefined,
        attrs: v.attrs,
        images: v.images,
      });
    }

    setIsSubmitting(true);
    try {
      const res = await saveProductAction({
        id: initialData?.id,
        name: name.trim(),
        sku: "",
        slug: slug.trim(),
        description: "",
        source_url: sourceUrl.trim(),
        category_id: categoryId || null,
        class_id: classId || null,
        status,
        variants: mappedVariants,
        attributes: [],
        images: [],
        price: 0,
      });

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan produk.";
        setServerError(msg);
        toast.error(msg);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (typeof window !== "undefined" && res.data?.id) {
        sessionStorage.setItem(ADMIN_LAST_EDITED_ID_KEY, res.data.id);
      }

      toast.success(
        isEditing
          ? `Produk "${name.trim()}" berhasil diperbarui.`
          : `Produk "${name.trim()}" berhasil ditambahkan.`
      );
      router.push("/admin/products");
      router.refresh();
    } catch {
      const msg = "Terjadi kesalahan saat menyimpan produk. Silakan coba lagi.";
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Kolom Kiri (2/3): Info Umum + Daftar Varian (1x input) */}
        <div className="space-y-6 lg:col-span-2">
          {/* Card Informasi Utama Produk */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Informasi Utama Produk
            </h2>

            {/* Nama Produk */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Nama Produk <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                placeholder="Contoh: Kaos Oversize Premium"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                required
              />
            </div>

            {/* Slug */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Slug URL{" "}
                  <span className="text-xs font-normal text-slate-400">
                    {isEditing
                      ? "(Tetap — slug tidak diubah saat edit)"
                      : "(Opsional, otomatis dari nama)"}
                  </span>
                </label>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      isSlugManuallyEditedRef.current = false;
                      setSlug(slugify(name));
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Generate ulang
                  </button>
                )}
              </div>
              <div
                className={cn(
                  "flex items-center rounded-xl border",
                  isEditing
                    ? "border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70"
                    : "border-slate-300 bg-slate-50/70 focus-within:border-slate-900 focus-within:bg-white"
                )}
              >
                <span className="pl-3.5 text-xs text-slate-400">/product/</span>
                <input
                  type="text"
                  value={slug}
                  readOnly={isEditing}
                  onChange={(e) => {
                    isSlugManuallyEditedRef.current = true;
                    setSlug(e.target.value);
                  }}
                  placeholder="kaos-oversize-premium"
                  className={cn(
                    "w-full bg-transparent px-2 py-2.5 text-sm focus:outline-none",
                    isEditing
                      ? "cursor-not-allowed text-slate-500"
                      : "text-slate-900"
                  )}
                />
              </div>
            </div>

            {/* Link Sumber Barang (Khusus Internal Admin) */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Link Sumber Barang / Supplier{" "}
                <span className="text-xs font-normal text-slate-400">
                  (Khusus Catatan Internal Admin)
                </span>
              </label>
              <input
                type="text"
                placeholder="Contoh: https://item.taobao.com/item.htm?id=... atau tautan supplier"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Tautan ini tidak tampil ke pembeli di katalog publik.
              </p>
            </div>
          </div>

          {/* Card Daftar Varian Produk (Minimal 1 Varian, Disimpan Atomik 1x Request) */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Daftar Varian Produk <span className="text-red-500">*</span>
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {variants.length} varian
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Untuk produk tunggal cukup isi 1 varian (mis. &ldquo;Standar&rdquo;).
                  Klik <b>Tambah Varian</b> bila ada beberapa pilihan warna,
                  ukuran, atau harga.
                </p>
              </div>

              <button
                type="button"
                onClick={handleAddVariant}
                className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Varian</span>
              </button>
            </div>

            <div className="space-y-4">
              {variants.map((variant, vIndex) => {
                const isExpanded = Boolean(expandedKeys[variant.localKey]);
                const baseIdr = computeVariantBaseIdr(variant);
                const displaySim =
                  classId && baseIdr > 0
                    ? simulateDisplayPrice(baseIdr, selectedClassRules)
                    : null;

                return (
                  <div
                    key={variant.localKey}
                    onClick={() => setFocusedVariantKey(variant.localKey)}
                    className={cn(
                      "overflow-hidden rounded-2xl border transition",
                      focusedVariantKey === variant.localKey
                        ? "border-slate-400 bg-slate-50/40 dark:border-slate-600"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/40"
                    )}
                  >
                    {/* Header Accordion Varian */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 dark:bg-slate-900/80">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedKeys((prev) => ({
                            ...prev,
                            [variant.localKey]: !isExpanded,
                          }))
                        }
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                          {vIndex + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                              {variant.name.trim() || `Varian #${vIndex + 1}`}
                            </span>
                            {variant.sku && (
                              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {variant.sku}
                              </span>
                            )}
                            {baseIdr > 0 && (
                              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                {formatIDR(
                                  displaySim ? displaySim.out : baseIdr
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                        )}
                      </button>

                      {variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveVariant(variant.localKey)}
                          title="Hapus varian ini"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="space-y-4 border-t border-slate-100 p-4 sm:p-5 dark:border-slate-800">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Nama Varian <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              value={variant.name}
                              onChange={(e) =>
                                updateVariant(variant.localKey, (prev) => ({
                                  ...prev,
                                  name: e.target.value,
                                }))
                              }
                              placeholder="mis. Standar atau Hitam - XL"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                              required
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                              SKU Varian (Otomatis)
                            </label>
                            <input
                              type="text"
                              value={variant.sku}
                              readOnly
                              tabIndex={-1}
                              aria-readonly="true"
                              placeholder="Memuat SKU otomatis..."
                              className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm font-semibold text-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                            />
                          </div>
                        </div>

                        {/* Harga Varian: CNY XOR IDR */}
                        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Sumber Harga Varian (Pilih Salah Satu)
                            </span>
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                              <button
                                type="button"
                                onClick={() =>
                                  updateVariant(variant.localKey, (prev) => ({
                                    ...prev,
                                    priceMode: "cny",
                                  }))
                                }
                                className={cn(
                                  "rounded-md px-3 py-1 text-[11px] font-semibold transition",
                                  variant.priceMode === "cny"
                                    ? "bg-slate-900 text-white"
                                    : "text-slate-600 hover:text-slate-900"
                                )}
                              >
                                Harga Yuan (CNY)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateVariant(variant.localKey, (prev) => ({
                                    ...prev,
                                    priceMode: "idr",
                                  }))
                                }
                                className={cn(
                                  "rounded-md px-3 py-1 text-[11px] font-semibold transition",
                                  variant.priceMode === "idr"
                                    ? "bg-slate-900 text-white"
                                    : "text-slate-600 hover:text-slate-900"
                                )}
                              >
                                Harga IDR (Rupiah)
                              </button>
                            </div>
                          </div>

                          {variant.priceMode === "cny" ? (
                            <div>
                              <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                                <span>Harga Yuan (CNY)</span>
                                {activeYuanRate ? (
                                  <span>
                                    Kurs aktif: {formatIDR(activeYuanRate)}
                                  </span>
                                ) : (
                                  <span>Kurs aktif belum tersedia</span>
                                )}
                              </div>
                              <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950">
                                <span className="text-sm font-semibold text-slate-400">
                                  ¥
                                </span>
                                <input
                                  type="number"
                                  min={0.01}
                                  step="any"
                                  value={variant.cnyInput}
                                  onChange={(e) =>
                                    updateVariant(variant.localKey, (prev) => ({
                                      ...prev,
                                      cnyInput: e.target.value,
                                    }))
                                  }
                                  placeholder="mis. 99.5"
                                  className="w-full bg-transparent px-2.5 py-2 text-sm font-bold text-slate-900 focus:outline-none dark:text-white"
                                />
                              </div>
                              {baseIdr > 0 && (
                                <p className="mt-1 text-[11px] text-slate-600">
                                  Estimasi base IDR: <b>{formatIDR(baseIdr)}</b>
                                </p>
                              )}
                            </div>
                          ) : (
                            <div>
                              <label className="mb-1 block text-[11px] text-slate-500">
                                Input Harga IDR Langsung
                              </label>
                              <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-950">
                                <span className="text-sm font-semibold text-slate-400">
                                  Rp
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  step="any"
                                  value={variant.idrInput}
                                  onChange={(e) =>
                                    updateVariant(variant.localKey, (prev) => ({
                                      ...prev,
                                      idrInput: e.target.value,
                                    }))
                                  }
                                  placeholder="mis. 280000"
                                  className="w-full bg-transparent px-2.5 py-2 text-sm font-bold text-slate-900 focus:outline-none dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {displaySim && baseIdr > 0 && (
                            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-900">
                              Estimasi Harga Tampil:{" "}
                              <b>{formatIDR(displaySim.out)}</b>
                              {displaySim.via && (
                                <span className="text-emerald-700">
                                  {" "}
                                  ({displaySim.via.name})
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Atribut Varian */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              Spesifikasi / Atribut Varian (Opsional)
                            </label>
                            <button
                              type="button"
                              onClick={() =>
                                updateVariant(variant.localKey, (prev) => ({
                                  ...prev,
                                  attrs: [...prev.attrs, { key: "", value: "" }],
                                }))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Plus className="h-3 w-3" />
                              <span>Tambah Atribut</span>
                            </button>
                          </div>

                          {variant.attrs.length === 0 ? (
                            <p className="text-[11px] text-slate-400">
                              Contoh: Warna = Hitam, Ukuran = XL, Bahan = Katun.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {variant.attrs.map((attr, attrIdx) => (
                                <div
                                  key={attrIdx}
                                  className="flex items-center gap-2"
                                >
                                  <input
                                    type="text"
                                    value={attr.key}
                                    onChange={(e) =>
                                      updateVariant(
                                        variant.localKey,
                                        (prev) => ({
                                          ...prev,
                                          attrs: prev.attrs.map((a, i) =>
                                            i === attrIdx
                                              ? { ...a, key: e.target.value }
                                              : a
                                          ),
                                        })
                                      )
                                    }
                                    placeholder="Nama (mis. Warna)"
                                    className="w-2/5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                  />
                                  <input
                                    type="text"
                                    value={attr.value}
                                    onChange={(e) =>
                                      updateVariant(
                                        variant.localKey,
                                        (prev) => ({
                                          ...prev,
                                          attrs: prev.attrs.map((a, i) =>
                                            i === attrIdx
                                              ? { ...a, value: e.target.value }
                                              : a
                                          ),
                                        })
                                      )
                                    }
                                    placeholder="Nilai (mis. Hitam)"
                                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateVariant(
                                        variant.localKey,
                                        (prev) => ({
                                          ...prev,
                                          attrs: prev.attrs.filter(
                                            (_, i) => i !== attrIdx
                                          ),
                                        })
                                      )
                                    }
                                    aria-label="Hapus atribut varian"
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Galeri Foto Varian */}
                        <div className="space-y-2">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Foto Varian
                          </label>
                          <MultiImageUploader
                            value={variant.images}
                            enableGlobalPaste={
                              focusedVariantKey === variant.localKey
                            }
                            onChange={(nextImages) =>
                              updateVariant(variant.localKey, (prev) => ({
                                ...prev,
                                images: nextImages,
                              }))
                            }
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Kolom Kanan (1/3): Status, Kategori, Class & Submit */}
        <div className="space-y-6">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Publikasi &amp; Klasifikasi
            </h2>

            {/* Status Publikasi */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                Status Produk
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="published">Published (Tampil di Katalog)</option>
                <option value="draft">Draft (Disembunyikan)</option>
              </select>
            </div>

            {/* Kategori Produk + Buat Cepat */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Kategori
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewCategoryInput((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  {showNewCategoryInput ? "Tutup" : "Kategori Baru"}
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">-- Pilih Kategori --</option>
                <CategorySelectOptions categories={categories} />
              </select>

              {showNewCategoryInput && (
                <div className="mt-2.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <select
                    value={newCategoryParentId}
                    onChange={(e) => setNewCategoryParentId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="">-- Kategori Utama (Tanpa Induk) --</option>
                    {getParentCategories(categories).map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        Sub-kategori di bawah: {cat.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Nama kategori baru..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isCreatingCategory}
                      onClick={handleCreateCategory}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isCreatingCategory ? "..." : "Buat"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Klasifikasi Harga (Product Class) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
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
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value="">
                  -- Tanpa Klasifikasi (Base apa adanya) --
                </option>
                {productClasses.map((pc) => (
                  <option key={pc.id} value={pc.id}>
                    {pc.name} ({pc.code})
                  </option>
                ))}
              </select>

              <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Ringkasan Harga Katalog
                  </span>
                  {classId && (
                    <Link
                      href={`/admin/price-rules?class_id=${encodeURIComponent(
                        classId
                      )}`}
                      className="text-[11px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                    >
                      Atur Rules
                    </Link>
                  )}
                </div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {summaryPreview.minDisplay > 0
                    ? `${summaryPreview.hasRange ? "Mulai " : ""}${formatIDR(
                        summaryPreview.minDisplay
                      )}`
                    : "Isi harga varian"}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {variants.length} varian &bull; harga produk di katalog
                  otomatis mengikuti varian termurah.
                </p>
              </div>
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
                    {isEditing ? "Simpan Perubahan" : "Terbitkan Produk"}
                  </>
                )}
              </button>

              <Link
                href="/admin/products"
                prefetch={false}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Batal &amp; Kembali
              </Link>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
