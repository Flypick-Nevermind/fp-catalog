import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { getAdminProductByIdAction } from "@/app/actions/product";
import ProductForm from "@/components/ProductForm";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface EditProductPageProps {
  params: {
    id: string;
  };
}

export default async function EditProductPage({
  params,
}: EditProductPageProps) {
  noStore();
  const categoriesRes = await listAdminCategoriesAction();
  const categories = categoriesRes.data || [];

  const productRes = await getAdminProductByIdAction(params.id, categories);
  if (!productRes.success || !productRes.data) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Edit Produk
              </h1>
              <p className="text-xs text-slate-500">
                Perbarui detail produk, harga, atau galeri foto
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <ProductForm initialData={productRes.data} categories={categories} />
      </main>
    </div>
  );
}
