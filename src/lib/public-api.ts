import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getInclusiveCategoryIds } from "@/lib/category-utils";
import { isValidProductSku } from "@/lib/utils";
import {
  BackendVariantOut,
  resolveProductFieldsFromVariants,
} from "@/lib/variant-utils";
import { Category, Product, ProductAttribute } from "@/types/database";

interface PublicCategoryOut {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  product_count?: number;
  created_at?: string;
}

interface PublicProductImageOut {
  url: string;
  is_primary: boolean;
  order_index: number;
}

interface PublicAttrItem {
  key: string;
  value: unknown;
}

interface PublicProductOut {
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
  attributes?: PublicAttrItem[];
  status?: "published" | "draft";
  images?: PublicProductImageOut[];
  primary_image?: string | null;
  variants?: BackendVariantOut[];
  cheapest_variant?: BackendVariantOut | null;
  created_at?: string;
}

interface PublicProductListResponse {
  items: PublicProductOut[];
  total: number;
  page: number;
  per_page: number;
}

export function mapPublicProduct(
  item: PublicProductOut,
  categoriesMap?: Map<string, Category>
): Product {
  const attributes: ProductAttribute[] = Array.isArray(item.attributes)
    ? item.attributes.map((attr) => ({
        key: String(attr.key ?? ""),
        value:
          attr.value !== undefined && attr.value !== null
            ? String(attr.value)
            : "",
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
    preferDisplayPrice: true,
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
    status: "published",
    created_at: item.created_at || new Date().toISOString(),
    categories: fallbackCategory,
    product_images: resolved.product_images,
    variants: resolved.variants,
    cheapest_variant: resolved.cheapest_variant,
  };
}

export async function fetchPublicCategories(): Promise<Category[]> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/public/categories`, {
      method: "GET",
      next: { revalidate: 60, tags: ["public-categories"] },
    });
    const parsed = await parseApiResponse<PublicCategoryOut[]>(res);
    if (!parsed.ok || !Array.isArray(parsed.data)) {
      return [];
    }

    return parsed.data.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      parent_id: c.parent_id ?? null,
      product_count:
        typeof c.product_count === "number" ? c.product_count : undefined,
      created_at: c.created_at || new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

export async function fetchAllPublicProducts(
  categories?: Category[]
): Promise<{ items: Product[]; total: number }> {
  const categoriesMap = new Map<string, Category>(
    (categories || []).map((c) => [c.id, c])
  );

  try {
    const fetchPage = async (page: number) => {
      const res = await fetch(
        `${getApiBaseUrl()}/public/products?page=${page}&per_page=100`,
        {
          method: "GET",
          next: { revalidate: 60, tags: ["public-products"] },
        }
      );
      return parseApiResponse<PublicProductListResponse>(res);
    };

    const first = await fetchPage(1);
    if (!first.ok || !first.data) {
      return { items: [], total: 0 };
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
      items: allItems.map((item) => mapPublicProduct(item, categoriesMap)),
      total,
    };
  } catch {
    return { items: [], total: 0 };
  }
}

export async function fetchPublicProductsTotal(): Promise<number> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/products?page=1&per_page=1`,
      {
        method: "GET",
        next: { revalidate: 60, tags: ["public-products"] },
      }
    );
    const parsed = await parseApiResponse<PublicProductListResponse>(res);
    return parsed.ok && parsed.data ? parsed.data.total ?? 0 : 0;
  } catch {
    return 0;
  }
}

export async function fetchPublicProductsPaged(options: {
  q?: string;
  sku?: string;
  categoryId?: string;
  page?: number;
  perPage?: number;
  categories?: Category[];
}): Promise<{ items: Product[]; total: number; page: number; perPage: number }> {
  const categoriesMap = new Map<string, Category>(
    (options.categories || []).map((c) => [c.id, c])
  );

  const params = new URLSearchParams();
  if (options.q) params.set("q", options.q);
  if (options.sku) params.set("sku", options.sku);
  if (options.categoryId) params.set("category_id", options.categoryId);
  params.set("page", String(options.page ?? 1));
  params.set("per_page", String(options.perPage ?? 20));

  try {
    const isBrowser = typeof window !== "undefined";
    const endpoint = isBrowser
      ? `/api/public/products?${params.toString()}`
      : `${getApiBaseUrl()}/public/products?${params.toString()}`;
    const res = await fetch(
      endpoint,
      isBrowser
        ? { method: "GET", cache: "no-store" }
        : { method: "GET", next: { revalidate: 60, tags: ["public-products"] } }
    );
    const parsed = await parseApiResponse<PublicProductListResponse>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        items: [],
        total: 0,
        page: options.page ?? 1,
        perPage: options.perPage ?? 20,
      };
    }

    const mappedItems = (parsed.data.items || []).map((item) =>
      mapPublicProduct(item, categoriesMap)
    );

    if (
      mappedItems.length === 0 &&
      options.q &&
      !options.sku &&
      (options.page ?? 1) === 1 &&
      isValidProductSku(options.q.trim())
    ) {
      return fetchPublicProductsPaged({
        ...options,
        q: undefined,
        sku: options.q.trim(),
      });
    }

    return {
      items: mappedItems,
      total: parsed.data.total ?? 0,
      page: parsed.data.page ?? (options.page ?? 1),
      perPage: parsed.data.per_page ?? (options.perPage ?? 20),
    };
  } catch {
    return {
      items: [],
      total: 0,
      page: options.page ?? 1,
      perPage: options.perPage ?? 20,
    };
  }
}

export async function fetchPublicProductsPage(options: {
  q?: string;
  categoryId?: string;
  page?: number;
  perPage?: number;
  categories?: Category[];
}): Promise<Product[]> {
  const res = await fetchPublicProductsPaged(options);
  return res.items;
}

/**
 * Mengambil produk publik untuk filter kategori (mendukung kategori induk yang memiliki sub-kategori).
 * Jika kategori terpilih punya sub-kategori dan backend memfilter secara exact-match,
 * seluruh produk dari kategori induk + sub-kategorinya diambil dan digabung tanpa duplikasi.
 */
export async function fetchPublicProductsForCategoryFilter(options: {
  q?: string;
  categoryId?: string;
  page?: number;
  perPage?: number;
  categories?: Category[];
  forceAll?: boolean;
}): Promise<{
  items: Product[];
  total: number;
  page: number;
  perPage: number;
  isComplete: boolean;
}> {
  const categories = options.categories || [];
  const inclusiveIds = options.categoryId
    ? Array.from(getInclusiveCategoryIds(categories, options.categoryId))
    : [];

  if (inclusiveIds.length <= 1 && !options.forceAll) {
    const res = await fetchPublicProductsPaged(options);
    return { ...res, isComplete: false };
  }

  const fetchAllForSingleCategory = async (
    catId?: string
  ): Promise<Product[]> => {
    const first = await fetchPublicProductsPaged({
      q: options.q,
      categoryId: catId,
      page: 1,
      perPage: 100,
      categories,
    });
    const collected = [...first.items];
    const totalPages = Math.ceil(first.total / 100);
    if (totalPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, idx) =>
          fetchPublicProductsPaged({
            q: options.q,
            categoryId: catId,
            page: idx + 2,
            perPage: 100,
            categories,
          })
        )
      );
      for (const pageRes of rest) {
        collected.push(...pageRes.items);
      }
    }
    return collected;
  };

  const targetIds: Array<string | undefined> =
    inclusiveIds.length > 0 ? inclusiveIds : [undefined];

  const perCategoryLists = await Promise.all(
    targetIds.map((id) => fetchAllForSingleCategory(id))
  );

  const seenIds = new Set<string>();
  const merged: Product[] = [];
  for (const list of perCategoryLists) {
    for (const item of list) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        merged.push(item);
      }
    }
  }

  return {
    items: merged,
    total: merged.length,
    page: 1,
    perPage: merged.length || (options.perPage ?? 20),
    isComplete: true,
  };
}

export async function fetchPublicProductBySlug(
  slug: string,
  categories?: Category[],
  options?: { noStore?: boolean }
): Promise<Product | null> {
  const categoriesMap = new Map<string, Category>(
    (categories || []).map((c) => [c.id, c])
  );

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/products/${encodeURIComponent(slug)}`,
      options?.noStore
        ? { method: "GET", cache: "no-store" }
        : {
            method: "GET",
            next: { revalidate: 60, tags: ["public-products"] },
          }
    );
    const parsed = await parseApiResponse<PublicProductOut>(res);
    if (!parsed.ok || !parsed.data) {
      return null;
    }

    return mapPublicProduct(parsed.data, categoriesMap);
  } catch {
    return null;
  }
}

export interface PublicYuanRateOut {
  id: string;
  rate: number;
  note?: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export async function fetchPublicActiveYuanRate(): Promise<number | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/public/yuan-rates/active`, {
      method: "GET",
      cache: "no-store",
    });
    const parsed = await parseApiResponse<PublicYuanRateOut>(res);
    if (!parsed.ok || !parsed.data || typeof parsed.data.rate !== "number") {
      return null;
    }
    return parsed.data.rate;
  } catch {
    return null;
  }
}
