import { Category } from "@/types/database";
import { isSub200gCategory } from "@/lib/jastip-calc";

export interface CategoryTreeNode {
  parent: Category;
  children: Category[];
}

/**
 * Mengembalikan daftar kategori induk (tanpa parent_id) terurut alfabetis.
 */
export function getParentCategories(categories: Category[]): Category[] {
  const idSet = new Set(categories.map((c) => c.id));
  return categories
    .filter((c) => !c.parent_id || !idSet.has(c.parent_id))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Mengembalikan daftar sub-kategori langsung dari suatu parent_id terurut alfabetis.
 */
export function getChildCategories(
  categories: Category[],
  parentId: string
): Category[] {
  return categories
    .filter((c) => c.parent_id === parentId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Membangun struktur pohon 2-level (Parent -> Children) untuk dropdown optgroup,
 * filter katalog, dan manajemen kategori admin.
 */
export function buildCategoryTree(categories: Category[]): CategoryTreeNode[] {
  const parents = getParentCategories(categories);
  const childrenByParent = new Map<string, Category[]>();

  for (const cat of categories) {
    if (cat.parent_id) {
      const list = childrenByParent.get(cat.parent_id) || [];
      list.push(cat);
      childrenByParent.set(cat.parent_id, list);
    }
  }

  return parents.map((parent) => ({
    parent,
    children: (childrenByParent.get(parent.id) || []).sort((a, b) =>
      a.name.localeCompare(b.name)
    ),
  }));
}

/**
 * Mengambil pasangan { category, parent } untuk sebuah categoryId.
 */
export function getCategoryWithParent(
  categories: Category[],
  categoryId?: string | null
): { category: Category | null; parent: Category | null } {
  if (!categoryId) return { category: null, parent: null };
  const category = categories.find((c) => c.id === categoryId) || null;
  if (!category) return { category: null, parent: null };
  const parent = category.parent_id
    ? categories.find((c) => c.id === category.parent_id) || null
    : null;
  return { category, parent };
}

/**
 * Menghasilkan label hierarki, misalnya "Squishy > Taba Squishy" atau "Bag".
 */
export function getCategoryPathLabel(
  categories: Category[],
  categoryId?: string | null,
  fallbackName?: string | null
): string {
  const { category, parent } = getCategoryWithParent(categories, categoryId);
  if (!category) return fallbackName || "";
  if (parent) return `${parent.name} > ${category.name}`;
  return category.name;
}

/**
 * Mengembalikan Set berisi ID kategori yang dipilih beserta seluruh sub-kategorinya
 * (mendukung inclusive filtering saat user memilih kategori induk).
 */
export function getInclusiveCategoryIds(
  categories: Category[],
  categoryIdOrSlug: string
): Set<string> {
  const matched = categories.find(
    (c) => c.id === categoryIdOrSlug || c.slug === categoryIdOrSlug
  );
  if (!matched) return new Set([categoryIdOrSlug]);

  const ids = new Set<string>([matched.id]);
  for (const c of categories) {
    if (c.parent_id === matched.id) {
      ids.add(c.id);
    }
  }
  return ids;
}

/**
 * Mengecek apakah suatu kategori (atau induknya) termasuk kategori bebas min 200g (Food/Snack).
 */
export function isCategoryOrParentSub200g(
  categories: Category[],
  categoryId?: string | null,
  fallbackNameOrSlug?: string | null
): boolean {
  const { category, parent } = getCategoryWithParent(categories, categoryId);
  if (isSub200gCategory(category?.name || category?.slug)) return true;
  if (isSub200gCategory(parent?.name || parent?.slug)) return true;
  if (!category && fallbackNameOrSlug) {
    return isSub200gCategory(fallbackNameOrSlug);
  }
  return false;
}

/**
 * Menghitung jumlah produk per kategori (diindeks oleh id & slug).
 * Catatan: field `product_count` dari API `/public/categories` sudah bersifat
 * inklusif (mencakup sub-kategori di bawah parent), sehingga tidak dijumlahkan ulang.
 * Saat menghitung fallback dari daftar `products`, jumlah anak tetap terakumulasi ke parent.
 */
export function resolveCategoryProductCounts(
  categories: Category[],
  products: Array<{
    category_id?: string | null;
    categories?: { slug?: string | null } | null;
  }> = []
): Record<string, number> {
  const counts: Record<string, number> = {};
  const hasServerCounts = categories.some(
    (c) => typeof c.product_count === "number"
  );

  if (hasServerCounts) {
    const childSumByParent = new Map<string, number>();
    for (const c of categories) {
      if (c.parent_id) {
        childSumByParent.set(
          c.parent_id,
          (childSumByParent.get(c.parent_id) || 0) + (c.product_count ?? 0)
        );
      }
    }

    for (const c of categories) {
      const serverCount = c.product_count ?? 0;
      const resolvedCount = c.parent_id
        ? serverCount
        : Math.max(serverCount, childSumByParent.get(c.id) ?? 0);
      counts[c.id] = resolvedCount;
      if (c.slug) {
        counts[c.slug] = resolvedCount;
      }
    }
    return counts;
  }

  const catById = new Map(categories.map((c) => [c.id, c]));
  for (const p of products) {
    if (p.category_id) {
      counts[p.category_id] = (counts[p.category_id] || 0) + 1;
      const cat = catById.get(p.category_id);
      if (cat?.parent_id) {
        counts[cat.parent_id] = (counts[cat.parent_id] || 0) + 1;
        const parent = catById.get(cat.parent_id);
        if (parent?.slug) {
          counts[parent.slug] = (counts[parent.slug] || 0) + 1;
        }
      }
    }
    if (p.categories?.slug) {
      counts[p.categories.slug] = (counts[p.categories.slug] || 0) + 1;
    }
  }
  return counts;
}
