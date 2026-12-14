import React from "react";
import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminPriceRulesAction } from "@/app/actions/price-rules";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import ProductForm from "@/components/organisms/ProductForm";
import { Category, PriceRule, ProductClass } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function NewProductPage() {
  noStore();
  let categories: Category[] = [];
  let productClasses: ProductClass[] = [];
  let priceRules: PriceRule[] = [];

  try {
    const [categoriesRes, classesRes, rulesRes] = await Promise.all([
      listAdminCategoriesAction(),
      listAdminProductClassesAction(),
      listAdminPriceRulesAction({ enabled: true }),
    ]);
    categories = categoriesRes.data || [];
    productClasses = classesRes.data || [];
    priceRules = rulesRes.data || [];
  } catch {
    categories = [];
    productClasses = [];
    priceRules = [];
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
            Unggah foto produk, spesifikasi dinamis, dan harga jual
          </p>
        </div>
      </div>

      <ProductForm
        categories={categories}
        productClasses={productClasses}
        priceRules={priceRules}
      />

      <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
        Ingin menambahkan <b>varian produk</b> (warna, ukuran, atau harga berbeda)?
        Simpan produk ini terlebih dahulu, lalu kelola varian pada halaman edit produk.
      </div>
    </div>
  );
}
