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
    <div className="space-y-6 pb-12">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali</span>
          </Link>
          <p className="text-xs text-slate-500">
            Perbarui detail produk, harga jual, atau galeri foto
          </p>
        </div>
      </div>

      <ProductForm initialData={productRes.data} categories={categories} />
    </div>
  );
}
