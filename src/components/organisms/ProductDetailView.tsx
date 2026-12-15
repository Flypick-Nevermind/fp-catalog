"use client";

import React, { useMemo, useState } from "react";
import {
  Layers,
  MessageCircle,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import ShareProductButton from "@/components/atoms/ShareProductButton";
import WishlistButton from "@/components/atoms/WishlistButton";
import ProductDetailActions from "@/components/molecules/ProductDetailActions";
import ProductGallery from "@/components/molecules/ProductGallery";
import { cn, formatIDR } from "@/lib/utils";
import {
  getVariantPriceSummary,
  mergeVariantGalleryImages,
} from "@/lib/variant-utils";
import { Product, ProductAttribute } from "@/types/database";

interface ProductDetailViewProps {
  product: Product;
  attributes: ProductAttribute[];
  descriptionParagraphs: string[];
  fallbackCoverUrl: string | null;
  initialVariantId?: string | null;
}

export default function ProductDetailView({
  product,
  attributes,
  descriptionParagraphs,
  fallbackCoverUrl,
  initialVariantId,
}: ProductDetailViewProps) {
  const variants = useMemo(() => product.variants || [], [product.variants]);
  const [variantSearch, setVariantSearch] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState<string>(() => {
    if (
      initialVariantId &&
      variants.some((v) => v.id === initialVariantId)
    ) {
      return initialVariantId;
    }
    return "";
  });

  const selectedVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) ?? null,
    [variants, selectedVariantId]
  );

  const hasManyVariants = variants.length > 6;
  const showVariantSearch = variants.length >= 8;
  const useGridVariantLayout = useMemo(
    () => variants.length > 4 || variants.some((v) => v.name.length > 24),
    [variants]
  );

  const filteredVariants = useMemo(() => {
    const q = variantSearch.trim().toLowerCase();
    if (!q) return variants;
    return variants.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.sku?.toLowerCase().includes(q) ?? false)
    );
  }, [variants, variantSearch]);

  const variantPriceSummary = useMemo(
    () => getVariantPriceSummary(variants, Number(product.price)),
    [variants, product.price]
  );

  const displayedImages = useMemo(
    () => mergeVariantGalleryImages(product.product_images, variants),
    [product.product_images, variants]
  );

  const selectedVariantFocusImage = useMemo(() => {
    if (!selectedVariant || selectedVariant.images.length === 0) return null;
    const primary = selectedVariant.images.find((i) => i.is_primary);
    return primary?.image_url || selectedVariant.images[0]?.image_url || null;
  }, [selectedVariant]);

  const displayedPrice = selectedVariant
    ? Number(selectedVariant.price)
    : Number(product.price);
  const displayedSku = selectedVariant?.sku || product.sku || null;
  const displayedCover =
    selectedVariantFocusImage ||
    displayedImages.find((img) => img.is_primary)?.image_url ||
    displayedImages[0]?.image_url ||
    fallbackCoverUrl;

  const displayedAttributes = useMemo(() => {
    if (!selectedVariant || selectedVariant.attrs.length === 0) {
      return attributes;
    }
    const merged = new Map<string, ProductAttribute>();
    for (const attr of attributes) {
      merged.set(attr.key.toLowerCase(), attr);
    }
    for (const vAttr of selectedVariant.attrs) {
      merged.set(vAttr.key.toLowerCase(), vAttr);
    }
    return Array.from(merged.values());
  }, [attributes, selectedVariant]);

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
      {/* Kolom Kiri (Galeri Interaktif Multi-Foto, sticky di desktop) */}
      <div className="lg:col-span-6 lg:sticky lg:top-24 lg:self-start">
        <ProductGallery
          images={displayedImages}
          focusImageUrl={selectedVariantFocusImage}
          productName={
            selectedVariant
              ? `${product.name} - ${selectedVariant.name}`
              : product.name
          }
        />
      </div>

      {/* Kolom Kanan (Info Produk, Varian, Spesifikasi, Deskripsi, CTA WhatsApp) */}
      <div className="flex flex-col space-y-6 lg:col-span-6">
        {/* Badges: Kategori, SKU & Tombol Share */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {product.categories?.name && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1 text-xs font-semibold text-white">
                <Sparkles className="h-3 w-3 text-amber-400" />
                {product.categories.name}
              </span>
            )}
            {displayedSku && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                SKU: {displayedSku}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <WishlistButton productId={product.id} showLabel />
            <ShareProductButton
              productName={product.name}
              productSlug={product.slug}
              productPrice={displayedPrice}
              productSku={displayedSku}
            />
          </div>
        </div>

        {/* Nama & Kartu Harga */}
        <div className="space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {product.name}
          </h1>

          <div className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-slate-50 to-slate-100/70 p-4 sm:p-5 dark:border-slate-800 dark:from-slate-900 dark:to-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Harga Katalog
              </p>
              {selectedVariant && (
                <span className="rounded-full bg-slate-900/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800 dark:bg-white/10 dark:text-slate-200">
                  Varian: {selectedVariant.name}
                </span>
              )}
            </div>
            <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {!selectedVariant && variantPriceSummary.hasRange && (
                <span className="mr-1.5 text-sm font-semibold text-slate-500">
                  Mulai
                </span>
              )}
              {formatIDR(displayedPrice)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Konfirmasi ketersediaan stok &amp; detail pengiriman langsung
              dengan admin via WhatsApp.
            </p>
          </div>
        </div>

        {/* Pemilih Varian Produk (hanya tampil bila terdapat > 1 varian) */}
        {variants.length > 1 && (
          <div
            data-testid="product-variant-selector"
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Pilih Varian ({variants.length})
              </span>
              {selectedVariant ? (
                <div className="flex max-w-full items-center gap-2">
                  <span className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                    {selectedVariant.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedVariantId("")}
                    className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    Reset
                  </button>
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Belum dipilih
                </span>
              )}
            </div>

            {showVariantSearch && (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={variantSearch}
                  onChange={(e) => setVariantSearch(e.target.value)}
                  placeholder={`Cari dari ${variants.length} varian...`}
                  aria-label="Cari varian produk"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-8 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-slate-500 dark:focus:bg-slate-800"
                />
                {variantSearch && (
                  <button
                    type="button"
                    aria-label="Hapus pencarian varian"
                    onClick={() => setVariantSearch("")}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <div
              className={cn(
                hasManyVariants &&
                  "max-h-60 overflow-y-auto pr-1 sm:max-h-64"
              )}
            >
              {filteredVariants.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-5 text-center dark:border-slate-700">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tidak ada varian yang cocok dengan &ldquo;{variantSearch}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => setVariantSearch("")}
                    className="mt-1.5 text-xs font-semibold text-slate-900 underline underline-offset-2 dark:text-white"
                  >
                    Tampilkan semua varian
                  </button>
                </div>
              ) : (
                <div
                  className={cn(
                    useGridVariantLayout
                      ? "grid grid-cols-1 gap-2 sm:grid-cols-2"
                      : "flex flex-wrap gap-2"
                  )}
                >
                  {filteredVariants.map((variant) => {
                    const isSelected = variant.id === selectedVariant?.id;
                    const thumb = variant.images[0]?.image_url || null;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelectedVariantId((prev) =>
                            prev === variant.id ? "" : variant.id
                          )
                        }
                        className={cn(
                          "inline-flex max-w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-all",
                          useGridVariantLayout && "h-full w-full items-start",
                          isSelected
                            ? "border-slate-900 bg-slate-900 text-white shadow-xs dark:border-white dark:bg-white dark:text-slate-900"
                            : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        )}
                      >
                        {thumb && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={variant.name}
                            className="mt-0.5 h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-black/10"
                          />
                        )}
                        <div className="min-w-0 flex-1 break-words leading-snug">
                          <span className="block font-semibold">
                            {variant.name}
                          </span>
                          <span
                            className={cn(
                              "mt-0.5 block text-[11px]",
                              isSelected
                                ? "text-slate-200 dark:text-slate-600"
                                : "text-slate-500 dark:text-slate-400"
                            )}
                          >
                            {formatIDR(variant.price)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tombol Aksi: Pesan Langsung & Titip Multi-Produk */}
        <ProductDetailActions
          product={{
            id: product.id,
            slug: product.slug,
            name: product.name,
            sku: displayedSku,
            variantId:
              selectedVariant?.id ??
              (variants.length === 1 ? variants[0].id : null),
            variantName:
              variants.length > 1 ? selectedVariant?.name ?? null : null,
            price: displayedPrice,
            coverUrl: displayedCover,
            categoryName: product.categories?.name,
          }}
        />

        {/* Jaminan Layanan (3 Badges) */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-3 text-center">
            <ShieldCheck className="mb-1.5 h-4 w-4 text-emerald-600" />
            <span className="text-[11px] font-semibold text-slate-700">
              Terpercaya
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-3 text-center">
            <MessageCircle className="mb-1.5 h-4 w-4 text-sky-600" />
            <span className="text-[11px] font-semibold text-slate-700">
              Respon Cepat
            </span>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-slate-200/80 bg-white p-3 text-center">
            <PackageCheck className="mb-1.5 h-4 w-4 text-amber-600" />
            <span className="text-[11px] font-semibold text-slate-700">
              Packing Aman
            </span>
          </div>
        </div>

        {/* Dynamic Specs Table */}
        {displayedAttributes.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
            <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-3.5">
              <Layers className="h-4 w-4 text-slate-600" />
              <h2 className="text-sm font-semibold text-slate-900">
                Spesifikasi Produk
              </h2>
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              {displayedAttributes.map((attr, idx) => (
                <div
                  key={`${attr.key}-${idx}`}
                  className="grid grid-cols-3 gap-4 px-5 py-3 hover:bg-slate-50/50"
                >
                  <dt className="font-medium text-slate-500">{attr.key}</dt>
                  <dd className="col-span-2 font-semibold text-slate-900">
                    {attr.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* Deskripsi Produk Lengkap */}
        {descriptionParagraphs.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500">
              Deskripsi Produk
            </h2>
            <div className="space-y-3 text-sm leading-relaxed text-slate-700">
              {descriptionParagraphs.map((paragraph, idx) => (
                <p key={idx} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
