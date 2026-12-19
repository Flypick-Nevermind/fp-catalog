"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import {
  createCategoryAction,
  listAdminCategoriesAction,
} from "@/app/actions/categories";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import { Category, Product, ProductAttribute, ProductStatus } from "@/types/database";
import { getPublicAttributes } from "@/lib/jastip-calc";
import { fetchPublicProductBySlug } from "@/lib/public-api";
import { PRODUCT_SKU_MAX_LENGTH } from "@/constants/product";
import { isValidProductSku, slugify } from "@/lib/utils";
import {
  BackendVariantOut,
  resolveProductFieldsFromVariants,
  validateAndBuildVariantPayload,
} from "@/lib/variant-utils";

const productAttributeSchema = z.object({
  key: z.string().trim().min(1, "Nama spesifikasi tidak boleh kosong"),
  value: z.string().trim().min(1, "Nilai spesifikasi tidak boleh kosong"),
});

const productImageSchema = z.object({
  image_url: z.string().url("URL gambar tidak valid"),
  is_primary: z.boolean(),
  order_index: z.number().int().min(0),
});

const productVariantSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Nama varian wajib diisi"),
  sku: z.string().nullable().optional(),
  price: z.coerce.number().nullable().optional(),
  yuan_price: z.coerce.number().nullable().optional(),
  attrs: z.array(productAttributeSchema).optional().default([]),
  images: z.array(productImageSchema).optional().default([]),
});

const productSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Nama produk minimal 2 karakter"),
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
  slug: z.string().trim().optional().default(""),
  description: z.string().trim().optional().default(""),
  source_url: z
    .string()
    .trim()
    .refine(
      (val) => !val || /^https?:\/\/.+/i.test(val),
      "Link Sumber / Referensi harus berupa URL http:// atau https://"
    )
    .optional()
    .default(""),
  price: z.coerce.number().min(0, "Harga tidak boleh negatif").optional().default(0),
  actual_weight_grams: z.coerce.number().int().min(0).nullable().optional(),
  weight_grams: z.coerce.number().int().min(0).optional(),
  yuan_price: z.coerce.number().min(0).optional(),
  yuan_multiplier: z.coerce.number().positive().optional(),
  rate_per_kg: z.coerce.number().min(0).optional(),
  use_auto_calc: z.boolean().optional(),
  category_id: z.string().nullable().optional(),
  class_id: z.string().nullable().optional(),
  status: z.enum(["published", "draft"]),
  attributes: z.array(productAttributeSchema).default([]),
  images: z.array(productImageSchema).default([]),
  variants: z
    .array(productVariantSchema)
    .min(1, "Minimal 1 varian produk wajib diisi"),
  allow_empty_images: z.boolean().optional(),
});

export type SaveProductPayload = z.infer<typeof productSchema>;

export interface ActionResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

interface BackendAttrItem {
  key: string;
  value: unknown;
}

interface BackendProductImageOut {
  url: string;
  is_primary: boolean;
  order_index: number;
}

interface BackendProductOut {
  id: string;
  name: string;
  sku?: string | null;
  slug: string;
  description?: string;
  source_url?: string;
  price?: number | null;
  display_price?: number | null;
  yuan_price?: number | null;
  category_id?: string | null;
  category_name?: string | null;
  class_id?: string | null;
  class_name?: string | null;
  attributes?: BackendAttrItem[];
  status: ProductStatus;
  images?: BackendProductImageOut[];
  image_count?: number;
  primary_image?: string | null;
  variants?: BackendVariantOut[];
  cheapest_variant?: BackendVariantOut | null;
  created_at?: string;
}

interface BackendProductListResponse {
  items: BackendProductOut[];
  total: number;
  page: number;
  per_page: number;
}

function mapBackendProduct(
  item: BackendProductOut,
  categoriesMap?: Map<string, Category>
): Product {
  const attributes: ProductAttribute[] = Array.isArray(item.attributes)
    ? item.attributes.map((attr) => ({
        key: String(attr.key ?? ""),
        value: attr.value !== undefined && attr.value !== null ? String(attr.value) : "",
      }))
    : [];

  let productImages = Array.isArray(item.images)
    ? item.images.map((img, idx) => ({
        id: `${item.id}-img-${idx}`,
        product_id: item.id,
        image_url: img.url,
        is_primary: Boolean(img.is_primary),
        order_index: typeof img.order_index === "number" ? img.order_index : idx,
      }))
    : [];

  if (productImages.length === 0 && item.primary_image) {
    productImages = [
      {
        id: `${item.id}-img-0`,
        product_id: item.id,
        image_url: item.primary_image,
        is_primary: true,
        order_index: 0,
      },
    ];
  }

  const matchedCategory =
    item.category_id && categoriesMap
      ? categoriesMap.get(item.category_id) ?? null
      : null;

  const fallbackCategory: Category | null =
    !matchedCategory && item.category_id && item.category_name
      ? {
          id: item.category_id,
          name: item.category_name,
          slug: "",
          parent_id: null,
          created_at: item.created_at || new Date().toISOString(),
        }
      : matchedCategory;

  const resolved = resolveProductFieldsFromVariants({
    productId: item.id,
    rawPrice: item.price,
    rawDisplayPrice: item.display_price,
    rawYuanPrice: item.yuan_price,
    rawSku: item.sku,
    rawAttributes: attributes,
    rawImages: productImages,
    rawVariants: item.variants,
    rawCheapestVariant: item.cheapest_variant,
    preferDisplayPrice: false,
  });

  return {
    id: item.id,
    name: item.name,
    sku: resolved.sku,
    slug: item.slug,
    description: item.description || "",
    source_url: item.source_url || "",
    price: resolved.price,
    display_price: resolved.display_price,
    yuan_price: resolved.yuan_price,
    category_id: item.category_id ?? null,
    class_id: item.class_id ?? null,
    class_name: item.class_name ?? null,
    attributes: resolved.attributes,
    status: item.status === "published" ? "published" : "draft",
    created_at: item.created_at || new Date().toISOString(),
    categories: fallbackCategory,
    product_images: resolved.product_images,
    variants: resolved.variants,
    cheapest_variant: resolved.cheapest_variant,
  };
}

/**
 * Mengambil 1 halaman daftar produk admin (`GET /admin/products?page=...&per_page=...`).
 */
export async function listAdminProductsPagedAction(options?: {
  page?: number;
  perPage?: number;
  status?: "published" | "draft";
  categoryId?: string;
  q?: string;
  sku?: string;
  categories?: Category[];
}): Promise<
  ActionResponse<{
    items: Product[];
    total: number;
    page: number;
    perPage: number;
  }>
> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }

  const categoriesMap = new Map<string, Category>(
    (options?.categories || []).map((c) => [c.id, c])
  );

  const page = Math.max(1, options?.page ?? 1);
  const perPage = Math.min(100, Math.max(1, options?.perPage ?? 10));

  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("per_page", String(perPage));
  if (options?.status) params.set("status", options.status);
  if (options?.categoryId) params.set("category_id", options.categoryId);
  if (options?.q) params.set("q", options.q);
  if (options?.sku) params.set("sku", options.sku);

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<BackendProductListResponse>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar produk.",
      };
    }

    const mappedItems = (parsed.data.items || []).map((item) =>
      mapBackendProduct(item, categoriesMap)
    );

    if (
      mappedItems.length === 0 &&
      options?.q &&
      !options?.sku &&
      page === 1 &&
      isValidProductSku(options.q.trim())
    ) {
      return listAdminProductsPagedAction({
        ...options,
        q: undefined,
        sku: options.q.trim(),
      });
    }

    return {
      success: true,
      data: {
        items: mappedItems,
        total: parsed.data.total ?? 0,
        page: parsed.data.page ?? page,
        perPage: parsed.data.per_page ?? perPage,
      },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Mengambil seluruh daftar produk admin (paginasi otomatis per 100 item).
 */
export async function listAdminProductsAction(
  categories?: Category[]
): Promise<ActionResponse<Product[]>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }

  const categoriesMap = new Map<string, Category>(
    (categories || []).map((c) => [c.id, c])
  );

  try {
    const fetchPage = async (page: number) => {
      const res = await fetch(
        `${getApiBaseUrl()}/admin/products?page=${page}&per_page=100`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
          },
          cache: "no-store",
        }
      );
      return parseApiResponse<BackendProductListResponse>(res);
    };

    const first = await fetchPage(1);
    if (!first.ok || !first.data) {
      return {
        success: false,
        error: first.errorMessage || "Gagal memuat daftar produk.",
      };
    }

    const allItems = [...(first.data.items || [])];
    const total = first.data.total || allItems.length;
    const perPage = first.data.per_page || 100;
    const totalPages = Math.ceil(total / perPage);

    if (totalPages > 1) {
      const restPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, i) => fetchPage(i + 2))
      );
      for (const pageRes of restPages) {
        if (pageRes.ok && pageRes.data?.items) {
          allItems.push(...pageRes.data.items);
        }
      }
    }

    return {
      success: true,
      data: allItems.map((item) => mapBackendProduct(item, categoriesMap)),
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Mengambil detail 1 produk admin berdasarkan ID.
 */
export async function getAdminProductByIdAction(
  productId: string,
  categories?: Category[]
): Promise<ActionResponse<Product | null>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir." };
  }

  const categoriesMap = new Map<string, Category>(
    (categories || []).map((c) => [c.id, c])
  );

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(productId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<BackendProductOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Produk tidak ditemukan.",
        data: null,
      };
    }

    return {
      success: true,
      data: mapBackendProduct(parsed.data, categoriesMap),
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
      data: null,
    };
  }
}

/**
 * Mengambil detail produk katalog publik (beserta seluruh varian & harga markup display_price)
 * untuk fitur "Ambil dari Katalog" pada form order admin.
 */
export async function getCatalogProductBySlugAction(
  slug: string
): Promise<ActionResponse<Product | null>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Sesi login telah berakhir.", data: null };
  }

  const cleanSlug = slug.trim();
  if (!cleanSlug) {
    return { success: false, error: "Slug produk tidak valid.", data: null };
  }

  const product = await fetchPublicProductBySlug(cleanSlug, undefined, {
    noStore: true,
  });
  if (!product) {
    return {
      success: false,
      error: "Produk katalog tidak ditemukan.",
      data: null,
    };
  }

  return { success: true, data: product };
}

/**
 * Mengambil data terbaru produk (jika edit) beserta daftar kategori dari server.
 */
export async function getLatestProductAndCategoriesAction(
  productId?: string
): Promise<
  ActionResponse<{
    product: Product | null;
    categories: Category[];
  }>
> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const categoriesRes = await listAdminCategoriesAction();
  const categories = categoriesRes.data || [];

  const product = productId
    ? (await getAdminProductByIdAction(productId, categories)).data ?? null
    : null;

  return {
    success: true,
    data: {
      product,
      categories,
    },
  };
}

/**
 * Mengunggah gambar produk ke backend `POST /admin/upload/image`.
 */
export async function uploadProductImageAction(
  formData: FormData
): Promise<ActionResponse<{ url: string; filename: string; size: number }>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Akses ditolak: Sesi admin tidak valid.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/upload/image`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: formData,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<{
      url: string;
      filename: string;
      size: number;
    }>(res);

    if (!parsed.ok || !parsed.data?.url) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengunggah gambar.",
      };
    }

    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server upload.",
    };
  }
}

/**
 * Menyimpan (Create atau Update) produk ke endpoint `/admin/products`.
 */
export async function saveProductAction(
  payload: SaveProductPayload
): Promise<ActionResponse<{ id: string; slug: string }>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
  }

  const parsed = productSchema.safeParse(payload);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      success: false,
      error: firstIssue?.message || "Data form produk tidak valid.",
    };
  }

  const data = parsed.data;
  const isUpdate = Boolean(data.id);

  const builtVariants: Record<string, unknown>[] = [];
  for (let i = 0; i < data.variants.length; i++) {
    const v = data.variants[i];
    const built = validateAndBuildVariantPayload(
      {
        id: v.id,
        name: v.name,
        sku: v.sku,
        price: v.price,
        yuan_price: v.yuan_price,
        attrs: getPublicAttributes(v.attrs || []),
        images: v.images || [],
      },
      { isUpdate }
    );
    if (built.error || !built.payload) {
      return {
        success: false,
        error: `Varian "${v.name || `#${i + 1}`}": ${
          built.error || "Data varian tidak valid."
        }`,
      };
    }
    builtVariants.push(built.payload);
  }

  const body: Record<string, unknown> = {
    name: data.name,
    status: data.status,
    variants: builtVariants,
  };

  const normalizedSlug = data.slug ? slugify(data.slug) : "";
  if (!isUpdate && normalizedSlug) {
    body.slug = normalizedSlug;
  }

  if (data.source_url) {
    body.source_url = data.source_url;
  } else if (isUpdate) {
    body.source_url = "";
  }

  if (data.category_id) {
    body.category_id = data.category_id;
  } else if (isUpdate) {
    body.category_id = "";
  }

  if (data.class_id) {
    body.class_id = data.class_id;
  } else if (isUpdate) {
    body.class_id = "";
  }

  try {
    const url = isUpdate
      ? `${getApiBaseUrl()}/admin/products/${encodeURIComponent(data.id!)}`
      : `${getApiBaseUrl()}/admin/products`;

    const res = await fetch(url, {
      method: isUpdate ? "PUT" : "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(body),
      cache: "no-store",
    });

    const apiRes = await parseApiResponse<
      Partial<BackendProductOut> & {
        id?: string;
        product_id?: string;
        slug?: string;
      }
    >(res);

    if (!apiRes.ok) {
      return {
        success: false,
        error: apiRes.errorMessage || "Gagal menyimpan produk.",
      };
    }

    revalidateTag("public-products");
    revalidateTag("public-categories");
    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/catalog");

    return {
      success: true,
      data: {
        id: apiRes.data?.product_id || apiRes.data?.id || data.id || "",
        slug: apiRes.data?.slug || data.slug,
      },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Menghapus produk berdasarkan ID.
 */
export async function deleteProductAction(
  productId: string
): Promise<ActionResponse> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(productId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghapus produk.",
      };
    }

    revalidateTag("public-products");
    revalidateTag("public-categories");
    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/catalog");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Mengubah status publikasi produk (published <-> draft) secara cepat.
 */
export async function toggleProductStatusAction(
  productId: string,
  nextStatus: "published" | "draft"
): Promise<ActionResponse> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(productId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengubah status produk.",
      };
    }

    revalidateTag("public-products");
    revalidateTag("public-categories");
    revalidatePath("/", "layout");
    revalidatePath("/admin", "layout");
    revalidatePath("/catalog");

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Menduplikasi produk beserta seluruh gambar & spesifikasinya sebagai Draft baru.
 */
export async function duplicateProductAction(
  sourceProductId: string
): Promise<ActionResponse<{ id: string; name: string }>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/products/${encodeURIComponent(
        sourceProductId
      )}/duplicate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    // Swagger menunjukkan /duplicate dapat mengembalikan { id, name } langsung atau terbungkus { success, data }
    let raw: unknown = null;
    try {
      raw = await res.json();
    } catch {
      raw = null;
    }

    if (!res.ok) {
      const errObj = raw as { error?: { message?: string } } | null;
      return {
        success: false,
        error: errObj?.error?.message || "Gagal menduplikasi produk.",
      };
    }

    const wrapped = raw as {
      success?: boolean;
      data?: { id?: string; name?: string };
      id?: string;
      name?: string;
    } | null;

    const duplicatedId = wrapped?.data?.id || wrapped?.id || "";
    const duplicatedName = wrapped?.data?.name || wrapped?.name || "";

    revalidatePath("/admin", "layout");
    revalidateTag("public-products");
    revalidateTag("public-categories");
    revalidatePath("/", "layout");

    return {
      success: true,
      data: { id: duplicatedId, name: duplicatedName },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server produk.",
    };
  }
}

/**
 * Mengubah status publikasi banyak produk sekaligus.
 */
export async function bulkUpdateProductStatusAction(
  productIds: string[],
  status: "published" | "draft"
): Promise<ActionResponse<{ updatedCount: number }>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: false, error: "Pilih minimal 1 produk." };
  }

  const results = await Promise.all(
    uniqueIds.map((id) => toggleProductStatusAction(id, status))
  );
  const updatedCount = results.filter((r) => r.success).length;

  if (updatedCount === 0) {
    return {
      success: false,
      error: results[0]?.error || "Gagal memperbarui status produk.",
    };
  }

  return { success: true, data: { updatedCount } };
}

async function bulkUpdateProductField(
  productIds: string[],
  payload: Record<string, unknown>,
  fallbackError: string
): Promise<ActionResponse<{ updatedCount: number }>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: false, error: "Pilih minimal 1 produk." };
  }

  const results = await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/admin/products/${encodeURIComponent(id)}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.accessToken}`,
            },
            body: JSON.stringify(payload),
            cache: "no-store",
          }
        );
        return parseApiResponse<unknown>(res);
      } catch {
        return { ok: false, errorMessage: "Gagal terhubung ke server." };
      }
    })
  );

  const updatedCount = results.filter((r) => r.ok).length;
  if (updatedCount === 0) {
    return {
      success: false,
      error: results[0]?.errorMessage || fallbackError,
    };
  }

  revalidateTag("public-products");
  revalidateTag("public-categories");
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/catalog");

  return { success: true, data: { updatedCount } };
}

/**
 * Memindahkan kategori banyak produk sekaligus.
 */
export async function bulkUpdateProductCategoryAction(
  productIds: string[],
  categoryId: string | null
): Promise<ActionResponse<{ updatedCount: number }>> {
  return bulkUpdateProductField(
    productIds,
    { category_id: categoryId || "" },
    "Gagal memperbarui kategori produk."
  );
}

/**
 * Mengubah klasifikasi harga (class) banyak produk sekaligus.
 */
export async function bulkUpdateProductClassAction(
  productIds: string[],
  classId: string | null
): Promise<ActionResponse<{ updatedCount: number }>> {
  return bulkUpdateProductField(
    productIds,
    { class_id: classId || "" },
    "Gagal memperbarui klasifikasi produk."
  );
}

/**
 * Menghapus banyak produk sekaligus.
 */
export async function bulkDeleteProductsAction(
  productIds: string[]
): Promise<ActionResponse<{ deletedCount: number }>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const uniqueIds = Array.from(new Set(productIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { success: false, error: "Pilih minimal 1 produk." };
  }

  const results = await Promise.all(
    uniqueIds.map((id) => deleteProductAction(id))
  );
  const deletedCount = results.filter((r) => r.success).length;

  if (deletedCount === 0) {
    return {
      success: false,
      error: results[0]?.error || "Gagal menghapus produk terpilih.",
    };
  }

  return { success: true, data: { deletedCount } };
}

export interface BulkImportProductItem {
  sourceUrl?: string;
  sku?: string;
  slug?: string;
  name: string;
  categoryName?: string;
  className?: string;
  status?: "published" | "draft";
  yuanPrice?: number;
  yuanMultiplier?: number;
  actualWeightGrams?: number | null;
  weightGrams?: number;
  ratePerKg?: number;
  finalPrice?: number;
  description?: string;
}

export interface BulkImportSummary {
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  errors: string[];
}

/**
 * Mengimpor banyak produk sekaligus dari Excel melalui `/admin/products`.
 */
export async function bulkImportProductsAction(
  rows: BulkImportProductItem[],
  options?: { forceDraftForNew?: boolean }
): Promise<ActionResponse<BulkImportSummary>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak: Sesi admin tidak valid." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { success: false, error: "Tidak ada baris produk untuk diimpor." };
  }

  const [categoriesRes, classesRes, productsRes] = await Promise.all([
    listAdminCategoriesAction(),
    listAdminProductClassesAction(),
    listAdminProductsAction(),
  ]);

  const categoriesList = categoriesRes.data || [];
  const categoryMap = new Map<string, string>();
  for (const cat of categoriesList) {
    categoryMap.set(cat.name.trim().toLowerCase(), cat.id);
  }

  const classMap = new Map<string, string>();
  for (const pc of classesRes.data || []) {
    classMap.set(pc.code.trim().toLowerCase(), pc.id);
    classMap.set(pc.name.trim().toLowerCase(), pc.id);
  }

  const existingBySlug = new Map<string, Product>();
  const existingByName = new Map<string, Product>();
  for (const p of productsRes.data || []) {
    if (p.slug) existingBySlug.set(p.slug.toLowerCase(), p);
    if (p.name) existingByName.set(p.name.trim().toLowerCase(), p);
  }

  const errors: string[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;
    const trimmedName = (row.name || "").trim();

    if (trimmedName.length < 2) {
      skippedCount++;
      errors.push(`Baris ${rowNum}: Nama produk minimal 2 karakter.`);
      continue;
    }

    let categoryId: string | undefined;
    const rawCatName = (row.categoryName || "").trim();
    if (rawCatName) {
      const catKey = rawCatName.toLowerCase();
      const existingCatId = categoryMap.get(catKey);
      if (existingCatId) {
        categoryId = existingCatId;
      } else {
        const createdCat = await createCategoryAction(rawCatName);
        if (createdCat.success && createdCat.data?.id) {
          categoryMap.set(catKey, createdCat.data.id);
          categoryId = createdCat.data.id;
        }
      }
    }

    const existing =
      (row.slug ? existingBySlug.get(row.slug.toLowerCase()) : undefined) ||
      existingByName.get(trimmedName.toLowerCase());

    const body: Record<string, unknown> = {
      name: trimmedName,
      status: existing
        ? row.status === "published"
          ? "published"
          : "draft"
        : options?.forceDraftForNew
        ? "draft"
        : row.status === "published"
        ? "published"
        : "draft",
    };

    if (row.sku && row.sku.trim()) {
      const cleanSku = row.sku.trim();
      if (!isValidProductSku(cleanSku)) {
        skippedCount++;
        errors.push(
          `Baris ${rowNum} (${trimmedName}): SKU hanya boleh huruf/angka saja (maks ${PRODUCT_SKU_MAX_LENGTH} karakter).`
        );
        continue;
      }
      if (!existing) {
        body.variants = [
          {
            name: "Standar",
            sku: cleanSku,
            price: Number(row.finalPrice) || 0,
            attrs: [],
            images: [],
          },
        ];
      }
    } else if (!existing) {
      body.variants = [
        {
          name: "Standar",
          price: Number(row.finalPrice) || 0,
          attrs: [],
          images: [],
        },
      ];
    }
    if (row.sourceUrl && /^https?:\/\/.+/i.test(row.sourceUrl.trim())) {
      body.source_url = row.sourceUrl.trim();
    }
    if (categoryId) {
      body.category_id = categoryId;
    }

    const rawClassName = (row.className || "").trim();
    if (rawClassName) {
      const matchedClassId = classMap.get(rawClassName.toLowerCase());
      if (!matchedClassId) {
        skippedCount++;
        errors.push(
          `Baris ${rowNum} (${trimmedName}): Klasifikasi "${rawClassName}" tidak ditemukan.`
        );
        continue;
      }
      body.class_id = matchedClassId;
    }

    try {
      const url = existing
        ? `${getApiBaseUrl()}/admin/products/${encodeURIComponent(existing.id)}`
        : `${getApiBaseUrl()}/admin/products`;

      const res = await fetch(url, {
        method: existing ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
      });

      const parsed = await parseApiResponse<unknown>(res);
      if (!parsed.ok) {
        skippedCount++;
        errors.push(
          `Baris ${rowNum} (${trimmedName}): ${
            parsed.errorMessage || "Gagal disimpan."
          }`
        );
      } else if (existing) {
        updatedCount++;
      } else {
        createdCount++;
      }
    } catch {
      skippedCount++;
      errors.push(`Baris ${rowNum} (${trimmedName}): Gagal terhubung ke server.`);
    }
  }

  revalidateTag("public-products");
  revalidateTag("public-categories");
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  revalidatePath("/catalog");

  return {
    success: true,
    data: {
      createdCount,
      updatedCount,
      skippedCount,
      errors,
    },
  };
}
