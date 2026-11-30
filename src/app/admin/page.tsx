import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { AlertCircle } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminProductsAction } from "@/app/actions/product";
import AdminProductTable from "@/components/AdminProductTable";
import { Category, Product } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminDashboardPage() {
  noStore();
  let products: Product[] = [];
  let categories: Category[] = [];
  let apiError: string | null = null;

  try {
    const [categoriesRes, productsRes] = await Promise.all([
      listAdminCategoriesAction(),
      listAdminProductsAction(),
    ]);

    categories = categoriesRes.data || [];
    const categoriesMap = new Map(categories.map((c) => [c.id, c]));

    if (!productsRes.success) {
      apiError = productsRes.error || "Gagal memuat produk dari server.";
    } else {
      products = (productsRes.data || []).map((p) => ({
        ...p,
        categories:
          p.category_id && categoriesMap.has(p.category_id)
            ? categoriesMap.get(p.category_id) ?? null
            : p.categories ?? null,
      }));
    }
  } catch (err) {
    apiError =
      err instanceof Error ? err.message : "Gagal terhubung ke server backend.";
  }

  return (
    <div className="space-y-8">
      {apiError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Perhatian Koneksi Backend</p>
            <p className="mt-0.5 text-xs">{apiError}</p>
          </div>
        </div>
      )}

      {/* Card Statistik Interaktif + Tabel Daftar Produk */}
      <AdminProductTable products={products} categories={categories} />
    </div>
  );
}
