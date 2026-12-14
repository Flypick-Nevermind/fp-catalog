import React from "react";
import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminPriceRulesAction } from "@/app/actions/price-rules";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import ProductForm from "@/components/organisms/ProductForm";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";
import { Category, PriceRule, ProductClass } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function NewProductPage() {
  noStore();
  let categories: Category[] = [];
  let productClasses: ProductClass[] = [];
  let priceRules: PriceRule[] = [];
  let activeYuanRate: number | null = null;

  try {
    const [categoriesRes, classesRes, rulesRes, rate] = await Promise.all([
      listAdminCategoriesAction(),
      listAdminProductClassesAction(),
      listAdminPriceRulesAction({ enabled: true }),
      fetchPublicActiveYuanRate(),
    ]);
    categories = categoriesRes.data || [];
    productClasses = classesRes.data || [];
    priceRules = rulesRes.data || [];
    activeYuanRate = rate;
  } catch {
    categories = [];
    productClasses = [];
    priceRules = [];
    activeYuanRate = null;
  }

  return (
    <div className="space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali</span>
          </Link>
          <p className="text-xs text-slate-500">
            Tambahkan produk beserta varian, harga jual, spesifikasi, dan foto dalam 1 langkah
          </p>
        </div>
      </div>

      <ProductForm
        categories={categories}
        productClasses={productClasses}
        priceRules={priceRules}
        initialActiveYuanRate={activeYuanRate}
      />
    </div>
  );
}
