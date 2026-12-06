import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { AlertCircle } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminProductsAction } from "@/app/actions/product";
import AdminCategoryManager from "@/components/organisms/AdminCategoryManager";
import { Category, Product } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminCategoriesPage() {
  noStore();
  let categories: Category[] = [];
  let products: Product[] = [];
  let apiError: string | null = null;

  try {
    const categoriesRes = await listAdminCategoriesAction();

    if (!categoriesRes.success) {
      apiError = categoriesRes.error || "Gagal memuat daftar kategori.";
    } else {
      categories = categoriesRes.data || [];
      const hasServerCounts = categories.some(
        (c) => typeof c.product_count === "number"
      );
      if (categories.length > 0 && !hasServerCounts) {
        const productsRes = await listAdminProductsAction();
        if (productsRes.success) {
          products = productsRes.data || [];
        }
      }
    }
  } catch (err) {
    apiError =
      err instanceof Error ? err.message : "Gagal terhubung ke server backend.";
  }

  return (
    <div className="space-y-6">
      {apiError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Perhatian Koneksi Backend</p>
            <p className="mt-0.5 text-xs">{apiError}</p>
          </div>
        </div>
      )}

      <AdminCategoryManager categories={categories} products={products} />
    </div>
  );
}
