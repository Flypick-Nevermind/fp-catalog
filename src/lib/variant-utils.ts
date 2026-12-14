import { PRODUCT_SKU_MAX_LENGTH, PRODUCT_SKU_PREFIX } from "@/constants/product";
import { getPublicAttributes } from "@/lib/jastip-calc";
import { isValidProductSku, sanitizeProductSkuInput } from "@/lib/utils";
import {
  ProductAttribute,
  ProductImage,
  ProductVariant,
} from "@/types/database";

export interface BackendVariantOut {
  id: string;
  name: string;
  sku?: string | null;
  price?: number | null;
  display_price?: number | null;
  yuan_price?: number | null;
  attrs?: Array<{ key: string; value: unknown }>;
  images?: Array<{
    url: string;
    is_primary: boolean;
    order_index: number;
  }>;
}

export interface VariantImageInput {
  image_url: string;
  is_primary: boolean;
  order_index: number;
}

export interface VariantFormInput {
  id?: string;
  name: string;
  sku?: string | null;
  price?: number | null;
  yuan_price?: number | null;
  attrs?: ProductAttribute[];
  images?: VariantImageInput[];
}

export interface VariantPayloadBuildResult {
  error: string | null;
  payload?: Record<string, unknown>;
}

/**
 * Memetakan `VariantOut` dari backend menjadi tipe `ProductVariant` frontend.
 */
export function mapBackendVariant(
  raw: BackendVariantOut,
  productId: string,
  options?: { preferDisplayPrice?: boolean }
): ProductVariant {
  const preferDisplay = options?.preferDisplayPrice ?? false;
  const attrs: ProductAttribute[] = Array.isArray(raw.attrs)
    ? raw.attrs.map((attr) => ({
        key: String(attr.key ?? ""),
        value:
          attr.value !== undefined && attr.value !== null
            ? String(attr.value)
            : "",
      }))
    : [];

  const images: ProductImage[] = Array.isArray(raw.images)
    ? raw.images
        .filter((img) => Boolean(img && typeof img.url === "string" && img.url))
        .map((img, idx) => ({
          id: `${productId}-var-${raw.id}-img-${idx}`,
          product_id: productId,
          image_url: img.url,
          is_primary: Boolean(img.is_primary),
          order_index:
            typeof img.order_index === "number" ? img.order_index : idx,
        }))
        .sort((a, b) => {
          if (a.is_primary && !b.is_primary) return -1;
          if (!a.is_primary && b.is_primary) return 1;
          return a.order_index - b.order_index;
        })
    : [];

  const rawPrice =
    preferDisplay && raw.display_price !== undefined && raw.display_price !== null
      ? Number(raw.display_price)
      : Number(raw.price ?? 0);

  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    sku: raw.sku ? String(raw.sku) : null,
    price: Number.isFinite(rawPrice) ? rawPrice : 0,
    display_price:
      raw.display_price !== undefined && raw.display_price !== null
        ? Number(raw.display_price)
        : null,
    yuan_price:
      raw.yuan_price !== undefined && raw.yuan_price !== null
        ? Number(raw.yuan_price)
        : null,
    attrs,
    images,
  };
}

/**
 * Memetakan array varian dari backend.
 */
export function mapBackendVariants(
  rawList: unknown,
  productId: string,
  options?: { preferDisplayPrice?: boolean }
): ProductVariant[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item): item is BackendVariantOut =>
      Boolean(item && typeof item === "object")
    )
    .map((item) => mapBackendVariant(item, productId, options));
}

/**
 * Memvalidasi input form varian dan membentuk payload `VariantIn` (menjaga aturan `price` XOR `yuan_price`).
 */
export function validateAndBuildVariantPayload(
  input: VariantFormInput,
  options?: { isUpdate?: boolean }
): VariantPayloadBuildResult {
  const name = (input.name || "").trim();
  if (!name) {
    return { error: "Nama varian wajib diisi." };
  }

  const trimmedSku = (input.sku || "").trim();
  if (trimmedSku) {
    if (
      trimmedSku.length > PRODUCT_SKU_MAX_LENGTH ||
      !isValidProductSku(trimmedSku)
    ) {
      return {
        error: `SKU varian hanya boleh huruf/angka (maks ${PRODUCT_SKU_MAX_LENGTH} karakter).`,
      };
    }
  }

  const rawPrice =
    input.price !== undefined && input.price !== null
      ? Number(input.price)
      : 0;
  const rawYuan =
    input.yuan_price !== undefined && input.yuan_price !== null
      ? Number(input.yuan_price)
      : 0;

  if (!Number.isFinite(rawPrice) || rawPrice < 0) {
    return { error: "Harga IDR varian tidak boleh negatif." };
  }
  if (!Number.isFinite(rawYuan) || rawYuan < 0) {
    return { error: "Harga Yuan (CNY) varian tidak boleh negatif." };
  }

  const hasIdr = rawPrice > 0;
  const hasYuan = rawYuan > 0;

  if (hasIdr && hasYuan) {
    return {
      error:
        "Pilih salah satu sumber harga varian: isi Harga CNY atau Harga IDR (tidak keduanya).",
    };
  }
  if (!hasIdr && !hasYuan) {
    return {
      error: "Harga varian wajib diisi (Harga IDR > 0 atau Harga CNY > 0).",
    };
  }

  const rawAttrs = Array.isArray(input.attrs) ? input.attrs : [];
  for (const attr of rawAttrs) {
    const k = (attr.key || "").trim();
    const v = (attr.value || "").trim();
    if ((k && !v) || (!k && v)) {
      return {
        error: "Setiap baris atribut varian harus memiliki nama dan nilai.",
      };
    }
  }
  const cleanAttrs = getPublicAttributes(rawAttrs);

  const rawImages = Array.isArray(input.images)
    ? input.images.filter((img) => Boolean(img.image_url?.trim()))
    : [];
  const hasPrimary = rawImages.some((img) => img.is_primary);
  const images = rawImages.map((img, idx) => ({
    url: img.image_url.trim(),
    is_primary: hasPrimary ? Boolean(img.is_primary) : idx === 0,
    order_index: idx,
  }));

  const payload: Record<string, unknown> = {
    name,
    attrs: cleanAttrs,
    images,
  };

  if (options?.isUpdate && input.id?.trim()) {
    payload.id = input.id.trim();
  }

  if (trimmedSku) {
    payload.sku = trimmedSku;
  } else if (options?.isUpdate) {
    payload.sku = "";
  }

  if (hasYuan) {
    payload.yuan_price = rawYuan;
  } else {
    payload.price = Math.round(rawPrice);
  }

  return { error: null, payload };
}

/**
 * Menghitung ringkasan rentang harga varian untuk badge katalog & admin.
 */
export function getVariantPriceSummary(
  variants: ProductVariant[] | undefined,
  fallbackPrice: number
): {
  count: number;
  minPrice: number;
  maxPrice: number;
  hasRange: boolean;
} {
  const list = Array.isArray(variants) ? variants : [];
  if (list.length === 0) {
    return {
      count: 0,
      minPrice: fallbackPrice,
      maxPrice: fallbackPrice,
      hasRange: false,
    };
  }

  const prices = list
    .map((v) => Number(v.price))
    .filter((p) => Number.isFinite(p) && p >= 0);

  if (prices.length === 0) {
    return {
      count: list.length,
      minPrice: fallbackPrice,
      maxPrice: fallbackPrice,
      hasRange: false,
    };
  }

  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  return {
    count: list.length,
    minPrice,
    maxPrice,
    hasRange: maxPrice > minPrice,
  };
}

/**
 * Menghasilkan SKU varian turunan deterministik dengan format `{SKU_INDUK}V{URUTAN}`
 * (mis. `FP001V1`, `FP001V2`), hanya huruf & angka maksimal 32 karakter.
 */
export function generateDerivedVariantSku(
  parentSku?: string | null,
  existingVariants: Array<{ id?: string; sku?: string | null }> = [],
  editingVariantId?: string | null
): string {
  const cleanParent = sanitizeProductSkuInput(parentSku || "").toUpperCase();
  const basePrefix = cleanParent || PRODUCT_SKU_PREFIX;

  const usedSkus = new Set<string>();
  let maxIndex = 0;
  const escapedBase = basePrefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const suffixRegex = new RegExp(`^${escapedBase}V(\\d+)$`, "i");

  for (const variant of existingVariants) {
    if (editingVariantId && variant.id === editingVariantId) {
      continue;
    }
    const existingSku = (variant.sku || "").trim().toUpperCase();
    if (!existingSku) continue;
    usedSkus.add(existingSku);
    const matched = existingSku.match(suffixRegex);
    if (matched?.[1]) {
      const parsed = Number(matched[1]);
      if (Number.isFinite(parsed) && parsed > maxIndex) {
        maxIndex = parsed;
      }
    }
  }

  let nextNum = Math.max(1, maxIndex + 1);
  while (true) {
    const suffix = `V${nextNum}`;
    const trimmedBase = basePrefix.slice(
      0,
      Math.max(1, PRODUCT_SKU_MAX_LENGTH - suffix.length)
    );
    const candidate = `${trimmedBase}${suffix}`.slice(0, PRODUCT_SKU_MAX_LENGTH);
    if (!usedSkus.has(candidate)) {
      return candidate;
    }
    nextNum += 1;
  }
}

/**
 * Kunci unik baris item pada Daftar Titipan agar varian berbeda dari produk yang sama tidak saling menimpa.
 */
export function getCartLineKey(
  productId: string,
  variantId?: string | null
): string {
  return variantId ? `${productId}::${variantId}` : productId;
}

function sortImagesPrimaryFirst(images: ProductImage[]): ProductImage[] {
  return [...images].sort((a, b) => {
    if (a.is_primary && !b.is_primary) return -1;
    if (!a.is_primary && b.is_primary) return 1;
    return a.order_index - b.order_index;
  });
}

/**
 * Menggabungkan foto produk induk dan foto semua varian secara berurutan tanpa duplikasi URL
 * (urutan posisi foto tetap: foto produk induk terlebih dahulu, disusul foto tiap varian).
 */
export function mergeVariantGalleryImages(
  productImages: ProductImage[] | undefined,
  variants: ProductVariant[] | undefined
): ProductImage[] {
  const baseImgs = sortImagesPrimaryFirst(productImages || []);
  const variantImgs = (variants || []).flatMap((v) =>
    sortImagesPrimaryFirst(v.images)
  );

  const orderedPool = [...baseImgs, ...variantImgs];

  const seenUrls = new Set<string>();
  const result: ProductImage[] = [];
  for (const img of orderedPool) {
    const key = (img.image_url || "").trim();
    if (!key || seenUrls.has(key)) continue;
    seenUrls.add(key);
    result.push({
      ...img,
      is_primary: result.length === 0,
      order_index: result.length,
    });
  }
  return result;
}

export interface CatalogVariantSwatch {
  id: string;
  name: string;
  price: number;
  sku?: string | null;
  imageUrl: string;
}

/**
 * Mengambil daftar thumbnail foto varian untuk ditampilkan pada kartu katalog.
 */
export function getCatalogVariantSwatches(
  variants: ProductVariant[] | undefined
): CatalogVariantSwatch[] {
  if (!Array.isArray(variants) || variants.length === 0) return [];
  const swatches: CatalogVariantSwatch[] = [];
  for (const v of variants) {
    const sorted = sortImagesPrimaryFirst(v.images || []);
    const thumb = sorted[0]?.image_url;
    if (!thumb) continue;
    swatches.push({
      id: v.id,
      name: v.name,
      price: Number(v.price) || 0,
      sku: v.sku ?? null,
      imageUrl: thumb,
    });
  }
  return swatches;
}

/**
 * Mengambil nilai price, yuan_price, sku, images, dan attributes produk P7 dari
 * `cheapest_variant` / `variants[]` dengan fallback kompatibel ke field root legacy.
 */
export function resolveProductFieldsFromVariants(params: {
  productId: string;
  rawPrice?: number | null;
  rawDisplayPrice?: number | null;
  rawYuanPrice?: number | null;
  rawSku?: string | null;
  rawAttributes?: ProductAttribute[];
  rawImages?: ProductImage[];
  rawVariants?: unknown;
  rawCheapestVariant?: unknown;
  preferDisplayPrice?: boolean;
}): {
  price: number;
  display_price: number | null;
  yuan_price: number | null;
  sku: string | null;
  attributes: ProductAttribute[];
  product_images: ProductImage[];
  variants: ProductVariant[];
  cheapest_variant: ProductVariant | null;
} {
  const preferDisplayPrice = params.preferDisplayPrice ?? false;
  const variants = mapBackendVariants(params.rawVariants, params.productId, {
    preferDisplayPrice,
  });

  const cheapest_variant =
    params.rawCheapestVariant &&
    typeof params.rawCheapestVariant === "object" &&
    !Array.isArray(params.rawCheapestVariant)
      ? mapBackendVariant(
          params.rawCheapestVariant as BackendVariantOut,
          params.productId,
          { preferDisplayPrice }
        )
      : null;

  const fallbackVariant = cheapest_variant ?? variants[0] ?? null;

  const resolvedPrice = preferDisplayPrice
    ? (params.rawDisplayPrice ??
        params.rawPrice ??
        fallbackVariant?.display_price ??
        fallbackVariant?.price ??
        0)
    : (params.rawPrice ?? fallbackVariant?.price ?? 0);

  const resolvedDisplayPrice =
    params.rawDisplayPrice !== undefined && params.rawDisplayPrice !== null
      ? Number(params.rawDisplayPrice)
      : fallbackVariant?.display_price ?? null;

  const resolvedYuanPrice =
    params.rawYuanPrice !== undefined && params.rawYuanPrice !== null
      ? Number(params.rawYuanPrice)
      : fallbackVariant?.yuan_price ?? null;

  const resolvedSku =
    (params.rawSku && params.rawSku.trim()) ||
    fallbackVariant?.sku ||
    null;

  const resolvedAttributes =
    params.rawAttributes && params.rawAttributes.length > 0
      ? params.rawAttributes
      : fallbackVariant?.attrs || [];

  let resolvedImages = params.rawImages || [];
  if (resolvedImages.length === 0) {
    if (fallbackVariant && fallbackVariant.images.length > 0) {
      resolvedImages = fallbackVariant.images;
    } else {
      const firstVariantWithImage = variants.find((v) => v.images.length > 0);
      if (firstVariantWithImage) {
        resolvedImages = firstVariantWithImage.images;
      }
    }
  }

  return {
    price: Number(resolvedPrice) || 0,
    display_price: resolvedDisplayPrice,
    yuan_price: resolvedYuanPrice,
    sku: resolvedSku,
    attributes: resolvedAttributes,
    product_images: resolvedImages,
    variants,
    cheapest_variant,
  };
}
