"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Loader2,
  Package,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { getCatalogProductBySlugAction } from "@/app/actions/product";
import { buildCatalogProductUrl } from "@/lib/order-utils";
import { fetchPublicProductsPaged } from "@/lib/public-api";
import { formatIDR } from "@/lib/utils";
import type { Product, ProductVariant } from "@/types/database";

export interface CatalogPickerSelection {
  name: string;
  unitPrice: number;
  link: string;
  sku?: string | null;
}

interface OrderCatalogPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectItem: (selected: CatalogPickerSelection) => void;
}

function getCoverImage(product: Product): string | null {
  const imgs = product.product_images || [];
  const primary = imgs.find((img) => img.is_primary) || imgs[0];
  return primary?.image_url || null;
}

export default function OrderCatalogPickerModal({
  isOpen,
  onClose,
  onSelectItem,
}: OrderCatalogPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingSlug, setLoadingSlug] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [variantSearch, setVariantSearch] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setSelectedProduct(null);
    setVariantSearch("");
    setLoadingSlug(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsLoading(true);
    const delay = searchQuery.trim() ? 250 : 0;

    const timer = setTimeout(async () => {
      try {
        const res = await fetchPublicProductsPaged({
          q: searchQuery.trim() || undefined,
          page: 1,
          perPage: 20,
        });
        if (!cancelled) {
          setProducts(res.items);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, searchQuery]);

  const variants = useMemo(
    () => selectedProduct?.variants || [],
    [selectedProduct]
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

  if (!isOpen) return null;

  const getSiteOrigin = () =>
    typeof window !== "undefined" ? window.location.origin : "";

  const handlePickProduct = async (product: Product) => {
    if (loadingSlug) return;
    setLoadingSlug(product.slug);
    try {
      const res = await getCatalogProductBySlugAction(product.slug);
      const detailed = res.success && res.data ? res.data : product;
      const productVariants = detailed.variants || [];

      if (productVariants.length > 1) {
        setSelectedProduct(detailed);
        setVariantSearch("");
        return;
      }

      const singleVariant = productVariants[0];
      onSelectItem({
        name: detailed.name,
        unitPrice: Math.round(Number(singleVariant?.price ?? detailed.price) || 0),
        link: buildCatalogProductUrl(detailed.slug, getSiteOrigin()),
        sku: singleVariant?.sku ?? detailed.sku ?? null,
      });
      onClose();
    } catch {
      toast.error("Gagal memuat detail produk katalog.");
    } finally {
      setLoadingSlug(null);
    }
  };

  const handlePickVariant = (variant: ProductVariant) => {
    if (!selectedProduct) return;
    onSelectItem({
      name: `${selectedProduct.name} — ${variant.name}`,
      unitPrice: Math.round(Number(variant.price) || 0),
      link: buildCatalogProductUrl(
        selectedProduct.slug,
        getSiteOrigin(),
        variant.id
      ),
      sku: variant.sku ?? selectedProduct.sku ?? null,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ambil Produk dari Katalog Flypick"
      className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-slate-700 dark:text-slate-200" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {selectedProduct
                ? "Pilih Varian Produk"
                : "Ambil Item dari Katalog Flypick"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal katalog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {selectedProduct ? (
          <>
            <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke hasil pencarian</span>
              </button>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {selectedProduct.name} ({variants.length} varian)
              </p>
              {variants.length >= 6 && (
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={variantSearch}
                    onChange={(e) => setVariantSearch(e.target.value)}
                    placeholder="Cari nama varian atau SKU..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-8 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {filteredVariants.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Tidak ada varian yang cocok.
                </p>
              ) : (
                filteredVariants.map((variant) => {
                  const thumb =
                    variant.images?.[0]?.image_url ||
                    getCoverImage(selectedProduct);
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => handlePickVariant(variant)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-900 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-500 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={variant.name}
                            className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-slate-800">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {variant.name}
                          </p>
                          {variant.sku && (
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                              SKU: {variant.sku}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-slate-900 dark:text-white">
                        {formatIDR(Number(variant.price))}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <>
            <div className="border-b border-slate-200 p-4 dark:border-slate-800">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama produk atau SKU (mis. FP0056V1)..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-10 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Hapus kata kunci"
                    onClick={() => setSearchQuery("")}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Harga otomatis mengikuti harga katalog Flypick (mode IDR, Yuan jadi -).
              </p>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memuat katalog produk...</span>
                </div>
              ) : products.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-500">
                  Produk katalog tidak ditemukan.
                </p>
              ) : (
                products.map((product) => {
                  const thumb = getCoverImage(product);
                  const isBusy = loadingSlug === product.slug;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={Boolean(loadingSlug)}
                      onClick={() => handlePickProduct(product)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-slate-900 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-500 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={product.name}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-slate-800">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="line-clamp-1 text-xs font-semibold text-slate-900 dark:text-white">
                            {product.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            {product.sku && (
                              <span className="font-mono">SKU: {product.sku}</span>
                            )}
                            {product.categories?.name && (
                              <span>• {product.categories.name}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {formatIDR(Number(product.price))}
                        </span>
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
