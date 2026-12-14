"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Boxes,
  ImageOff,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createProductVariantAction,
  deleteProductVariantAction,
  updateProductVariantAction,
} from "@/app/actions/variants";
import MultiImageUploader, {
  UploadedImageItem,
} from "@/components/molecules/MultiImageUploader";
import { simulateDisplayPrice } from "@/lib/price-rules-utils";
import { generateDerivedVariantSku } from "@/lib/variant-utils";
import { cn, formatIDR } from "@/lib/utils";
import {
  PriceRule,
  ProductAttribute,
  ProductVariant,
} from "@/types/database";

interface AdminProductVariantsManagerProps {
  productId: string;
  productSlug: string;
  productName: string;
  productSku?: string | null;
  productClassId?: string | null;
  priceRules: PriceRule[];
  activeYuanRate?: number | null;
  initialVariants: ProductVariant[];
  initialError?: string | null;
}

type PriceMode = "idr" | "cny";

export default function AdminProductVariantsManager({
  productId,
  productSlug,
  productName,
  productSku,
  productClassId,
  priceRules,
  activeYuanRate,
  initialVariants,
  initialError,
}: AdminProductVariantsManagerProps) {
  const router = useRouter();
  const [variants, setVariants] = useState<ProductVariant[]>(initialVariants);
  useEffect(() => {
    setVariants(initialVariants);
  }, [initialVariants]);

  const classRules = useMemo(() => {
    if (!productClassId) return [];
    return priceRules.filter((r) => r.class_id === productClassId && r.enabled);
  }, [priceRules, productClassId]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(
    null
  );
  const [nameInput, setNameInput] = useState("");
  const [skuInput, setSkuInput] = useState("");
  const [priceMode, setPriceMode] = useState<PriceMode>("idr");
  const [idrInput, setIdrInput] = useState("");
  const [cnyInput, setCnyInput] = useState("");
  const [attrs, setAttrs] = useState<ProductAttribute[]>([]);
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deletingVariant, setDeletingVariant] = useState<ProductVariant | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const openCreateModal = () => {
    setEditingVariant(null);
    setNameInput("");
    setSkuInput(generateDerivedVariantSku(productSku, variants));
    setPriceMode(activeYuanRate ? "cny" : "idr");
    setIdrInput("");
    setCnyInput("");
    setAttrs([]);
    setImages([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (variant: ProductVariant) => {
    setEditingVariant(variant);
    setNameInput(variant.name);
    setSkuInput(
      variant.sku ||
        generateDerivedVariantSku(productSku, variants, variant.id)
    );
    const hasYuan = Boolean(variant.yuan_price && variant.yuan_price > 0);
    setPriceMode(hasYuan ? "cny" : "idr");
    setIdrInput(hasYuan ? "" : String(variant.price || 0));
    setCnyInput(hasYuan ? String(variant.yuan_price) : "");
    setAttrs(variant.attrs.map((a) => ({ key: a.key, value: a.value })));
    setImages(
      variant.images.map((img, idx) => ({
        image_url: img.image_url,
        is_primary: img.is_primary,
        order_index: typeof img.order_index === "number" ? img.order_index : idx,
      }))
    );
    setFormError(null);
    setModalOpen(true);
  };

  const estimatedBaseIdr = useMemo(() => {
    if (priceMode === "cny") {
      const yuan = Number(cnyInput);
      if (!Number.isFinite(yuan) || yuan <= 0 || !activeYuanRate) return 0;
      return Math.round(yuan * activeYuanRate);
    }
    const idr = Number(idrInput);
    return Number.isFinite(idr) && idr > 0 ? Math.round(idr) : 0;
  }, [priceMode, cnyInput, idrInput, activeYuanRate]);

  const markupPreview = useMemo(() => {
    if (!productClassId || estimatedBaseIdr <= 0) return null;
    const sim = simulateDisplayPrice(estimatedBaseIdr, classRules);
    return {
      displayPrice: sim.out,
      matchedRule: sim.via,
    };
  }, [productClassId, estimatedBaseIdr, classRules]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    const parsedYuan = priceMode === "cny" ? Number(cnyInput) : 0;
    const parsedIdr = priceMode === "idr" ? Number(idrInput) : 0;

    if (priceMode === "cny" && (!Number.isFinite(parsedYuan) || parsedYuan <= 0)) {
      setFormError("Harga Yuan (CNY) harus lebih dari 0.");
      return;
    }
    if (priceMode === "idr" && (!Number.isFinite(parsedIdr) || parsedIdr <= 0)) {
      setFormError("Harga IDR harus lebih dari 0.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: nameInput,
        sku: skuInput,
        price: priceMode === "idr" ? parsedIdr : undefined,
        yuan_price: priceMode === "cny" ? parsedYuan : undefined,
        attrs,
        images,
      };

      const res = editingVariant
        ? await updateProductVariantAction(
            editingVariant.id,
            productId,
            payload,
            productSlug
          )
        : await createProductVariantAction(productId, payload, productSlug);

      if (!res.success) {
        const msg = res.error || "Gagal menyimpan varian produk.";
        setFormError(msg);
        toast.error(msg);
        return;
      }

      if (res.data) {
        const saved = res.data;
        setVariants((prev) =>
          editingVariant
            ? prev.map((v) => (v.id === saved.id ? saved : v))
            : [...prev, saved]
        );
      }

      setModalOpen(false);
      toast.success(
        editingVariant
          ? "Varian produk berhasil diperbarui."
          : "Varian baru berhasil ditambahkan."
      );
      router.refresh();
    } catch {
      const msg = "Gagal terhubung ke server.";
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingVariant || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteProductVariantAction(
        deletingVariant.id,
        productId,
        productSlug
      );
      if (!res.success) {
        toast.error(res.error || "Gagal menghapus varian.");
        return;
      }
      setVariants((prev) => prev.filter((v) => v.id !== deletingVariant.id));
      setDeletingVariant(null);
      toast.success("Varian produk berhasil dihapus.");
      router.refresh();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Boxes className="h-5 w-5 text-slate-700 dark:text-slate-200" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Varian Produk
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {variants.length} varian
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Kelola opsi varian untuk <b>{productName}</b> (warna, ukuran,
            paket, dll.). Saat varian tersedia, harga katalog produk otomatis
            mengikuti harga varian terendah.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Varian</span>
        </button>
      </div>

      {initialError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{initialError}</span>
        </div>
      )}

      {variants.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center dark:border-slate-700 dark:bg-slate-950/40">
          <Boxes className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
            Belum ada varian untuk produk ini
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Produk saat ini memakai harga dasar tunggal. Tambahkan varian jika
            produk memiliki beberapa pilihan warna, ukuran, atau harga berbeda.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {variants.map((variant) => {
            const cover = variant.images[0]?.image_url || null;
            const variantMarkup = productClassId
              ? simulateDisplayPrice(variant.price, classRules)
              : null;

            return (
              <div
                key={variant.id}
                className="flex items-start gap-3.5 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/50"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={cover}
                      alt={variant.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <ImageOff className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {variant.name}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {variant.sku && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            SKU: {variant.sku}
                          </span>
                        )}
                        {variant.yuan_price ? (
                          <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                            ¥ {variant.yuan_price}
                          </span>
                        ) : null}
                        {variant.images.length > 0 && (
                          <span className="text-slate-400">
                            {variant.images.length} foto
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(variant)}
                        title="Edit Varian"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingVariant(variant)}
                        title="Hapus Varian"
                        className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      Base: {formatIDR(variant.price)}
                    </span>
                    {variantMarkup && variantMarkup.out !== variant.price && (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Tampil: {formatIDR(variantMarkup.out)}
                      </span>
                    )}
                  </div>

                  {variant.attrs.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {variant.attrs.map((attr, idx) => (
                        <span
                          key={`${attr.key}-${idx}`}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {attr.key}: <b>{attr.value}</b>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Varian */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingVariant ? "Edit Varian Produk" : "Tambah Varian Produk"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Isi nama varian, sumber harga (CNY atau IDR), atribut, serta
                  foto khusus varian bila ada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-5">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nama Varian <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="mis. Hitam - XL"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    SKU Varian (Otomatis)
                  </label>
                  <input
                    type="text"
                    value={skuInput}
                    readOnly
                    tabIndex={-1}
                    aria-readonly="true"
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm font-semibold text-slate-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Otomatis diturunkan dari SKU produk induk.
                  </p>
                </div>
              </div>

              {/* Sumber Harga Varian: CNY XOR IDR */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Sumber Harga Varian (Pilih Salah Satu)
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setPriceMode("cny")}
                      className={cn(
                        "rounded-md px-3 py-1 text-[11px] font-semibold transition",
                        priceMode === "cny"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      Harga Yuan (CNY)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPriceMode("idr")}
                      className={cn(
                        "rounded-md px-3 py-1 text-[11px] font-semibold transition",
                        priceMode === "idr"
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      Harga IDR (Rupiah)
                    </button>
                  </div>
                </div>

                {priceMode === "cny" ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Input Harga Yuan (CNY)</span>
                      {activeYuanRate ? (
                        <span>Kurs aktif: {formatIDR(activeYuanRate)}</span>
                      ) : (
                        <span>Kurs aktif belum tersedia</span>
                      )}
                    </div>
                    <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
                      <span className="text-sm font-semibold text-slate-400">
                        ¥
                      </span>
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        value={cnyInput}
                        onChange={(e) => setCnyInput(e.target.value)}
                        placeholder="mis. 99.5"
                        className="w-full bg-transparent px-2.5 py-2 text-sm font-bold text-slate-900 focus:outline-none dark:text-white"
                        required
                      />
                    </div>
                    {estimatedBaseIdr > 0 && (
                      <p className="mt-1.5 text-[11px] text-slate-600">
                        Estimasi base IDR:{" "}
                        <b>{formatIDR(estimatedBaseIdr)}</b>
                      </p>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-500">
                      Input Harga IDR Langsung
                    </label>
                    <div className="flex items-center rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-700 dark:bg-slate-900">
                      <span className="text-sm font-semibold text-slate-400">
                        Rp
                      </span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={idrInput}
                        onChange={(e) => setIdrInput(e.target.value)}
                        placeholder="mis. 280000"
                        className="w-full bg-transparent px-2.5 py-2 text-sm font-bold text-slate-900 focus:outline-none dark:text-white"
                        required
                      />
                    </div>
                  </div>
                )}

                {markupPreview && estimatedBaseIdr > 0 && (
                  <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-900">
                    Estimasi Harga Tampil (Class):{" "}
                    <b>{formatIDR(markupPreview.displayPrice)}</b>
                    {markupPreview.matchedRule && (
                      <span className="text-emerald-700">
                        {" "}
                        ({markupPreview.matchedRule.name})
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Atribut Varian */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Atribut Varian (Opsional)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAttrs((prev) => [...prev, { key: "", value: "" }])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Tambah Atribut</span>
                  </button>
                </div>

                {attrs.length === 0 ? (
                  <p className="text-[11px] text-slate-400">
                    Contoh: Warna = Hitam, Ukuran = XL.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {attrs.map((attr, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={attr.key}
                          onChange={(e) =>
                            setAttrs((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, key: e.target.value } : a
                              )
                            )
                          }
                          placeholder="Nama (mis. Warna)"
                          className="w-2/5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={attr.value}
                          onChange={(e) =>
                            setAttrs((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, value: e.target.value } : a
                              )
                            )
                          }
                          placeholder="Nilai (mis. Hitam)"
                          className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttrs((prev) => prev.filter((_, i) => i !== idx))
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

              {/* Foto Varian */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Foto Varian (Opsional)
                </label>
                <MultiImageUploader value={images} onChange={setImages} />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {editingVariant ? "Simpan Varian" : "Tambah Varian"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Varian */}
      {deletingVariant && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Hapus Varian Produk?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
              Yakin ingin menghapus varian{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {deletingVariant.name}
              </span>
              ? Foto varian ini juga akan ikut terhapus.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingVariant(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Hapus</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
