import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { AlertCircle } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminPriceRulesAction } from "@/app/actions/price-rules";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import { listAdminProductsPagedAction } from "@/app/actions/product";
import AdminProductTable from "@/components/organisms/AdminProductTable";
import { Category, PriceRule, Product, ProductClass } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminProductsPage() {
  noStore();
  let products: Product[] = [];
  let categories: Category[] = [];
  let priceRules: PriceRule[] = [];
  let productClasses: ProductClass[] = [];
  let totalProducts = 0;
  let publishedTotal = 0;
  let draftTotal = 0;
  let apiError: string | null = null;

  try {
    const [
      categoriesRes,
      classesRes,
      rulesRes,
      firstPageRes,
      publishedRes,
      draftRes,
    ] = await Promise.all([
      listAdminCategoriesAction(),
      listAdminProductClassesAction(),
      listAdminPriceRulesAction({ enabled: true }),
      listAdminProductsPagedAction({ page: 1, perPage: 10 }),
      listAdminProductsPagedAction({
        page: 1,
        perPage: 1,
        status: "published",
      }),
      listAdminProductsPagedAction({
        page: 1,
        perPage: 1,
        status: "draft",
      }),
    ]);

    categories = categoriesRes.data || [];
    productClasses = classesRes.data || [];
    priceRules = rulesRes.data || [];
    const categoriesMap = new Map(categories.map((c) => [c.id, c]));

    if (!firstPageRes.success || !firstPageRes.data) {
      apiError = firstPageRes.error || "Gagal memuat produk dari server.";
    } else {
      products = firstPageRes.data.items.map((p) => ({
        ...p,
        categories:
          p.category_id && categoriesMap.has(p.category_id)
            ? categoriesMap.get(p.category_id) ?? null
            : p.categories ?? null,
      }));
      totalProducts = firstPageRes.data.total;
      publishedTotal = publishedRes.data?.total ?? 0;
      draftTotal = draftRes.data?.total ?? 0;
    }
  } catch (err) {
    apiError =
      err instanceof Error ? err.message : "Gagal terhubung ke server backend.";
  }

  return (
    <div className="space-y-8">
      {apiError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Perhatian Koneksi Backend</p>
            <p className="mt-0.5 text-xs">{apiError}</p>
          </div>
        </div>
      )}

      {/* Card Statistik Interaktif + Tabel Daftar Produk */}
      <AdminProductTable
        products={products}
        categories={categories}
        priceRules={priceRules}
        productClasses={productClasses}
        totalProductsCount={totalProducts}
        publishedProductsCount={publishedTotal}
        draftProductsCount={draftTotal}
      />
    </div>
  );
}
