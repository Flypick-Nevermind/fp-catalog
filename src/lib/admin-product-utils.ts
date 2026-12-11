import { Category, Product } from "@/types/database";
import {
  getCategoryPathLabel,
  getInclusiveCategoryIds,
} from "@/lib/category-utils";

export interface AdminProductFilterOptions {
  statusFilter: "all" | "published" | "draft";
  categoryFilter: string;
  classFilter?: string;
  searchQuery: string;
}

/**
 * Filter produk admin secara konsisten (status, kategori inklusif / tanpa kategori,
 * klasifikasi harga / tanpa class, serta pencarian nama, slug, SKU, dan label kategori).
 */
export function filterAdminProducts(
  products: Product[],
  categories: Category[],
  options: AdminProductFilterOptions
): Product[] {
  const q = options.searchQuery.trim().toLowerCase();
  const classFilter = options.classFilter ?? "all";
  const inclusiveIds =
    options.categoryFilter !== "all" &&
    options.categoryFilter !== "uncategorized"
      ? getInclusiveCategoryIds(categories, options.categoryFilter)
      : null;

  return products.filter((p) => {
    if (options.statusFilter !== "all" && p.status !== options.statusFilter) {
      return false;
    }

    if (options.categoryFilter === "uncategorized") {
      if (p.category_id) return false;
    } else if (options.categoryFilter !== "all") {
      if (!p.category_id || !inclusiveIds?.has(p.category_id)) return false;
    }

    if (classFilter === "unclassified") {
      if (p.class_id) return false;
    } else if (classFilter !== "all") {
      if (p.class_id !== classFilter) return false;
    }

    if (!q) return true;

    const catLabel = getCategoryPathLabel(
      categories,
      p.category_id,
      p.categories?.name
    ).toLowerCase();

    return (
      p.name.toLowerCase().includes(q) ||
      p.slug.toLowerCase().includes(q) ||
      (p.sku || "").toLowerCase().includes(q) ||
      catLabel.includes(q)
    );
  });
}
