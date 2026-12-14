import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { listAdminCategoriesAction } from "@/app/actions/categories";
import { listAdminPriceRulesAction } from "@/app/actions/price-rules";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import { getAdminProductByIdAction } from "@/app/actions/product";
import { listProductVariantsAction } from "@/app/actions/variants";
import AdminProductVariantsManager from "@/components/organisms/AdminProductVariantsManager";
import ProductForm from "@/components/organisms/ProductForm";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";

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
  const [
    categoriesRes,
    classesRes,
    rulesRes,
    productRes,
    variantsRes,
    activeYuanRate,
  ] = await Promise.all([
    listAdminCategoriesAction(),
    listAdminProductClassesAction(),
    listAdminPriceRulesAction({ enabled: true }),
    getAdminProductByIdAction(params.id),
    listProductVariantsAction(params.id),
    fetchPublicActiveYuanRate(),
  ]);
  const categories = categoriesRes.data || [];
  const productClasses = classesRes.data || [];
  const priceRules = rulesRes.data || [];
  if (!productRes.success || !productRes.data) {
    notFound();
  }

  const categoriesMap = new Map(categories.map((c) => [c.id, c]));
  const product = {
    ...productRes.data,
    categories:
      productRes.data.category_id && categoriesMap.has(productRes.data.category_id)
        ? categoriesMap.get(productRes.data.category_id) ?? null
        : productRes.data.categories ?? null,
  };
  const initialVariants = variantsRes.success
    ? variantsRes.data || []
    : product.variants || [];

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
            Perbarui detail produk, harga jual, varian, atau galeri foto
          </p>
        </div>
      </div>

      <ProductForm
        key={product.id}
        initialData={product}
        categories={categories}
        productClasses={productClasses}
        priceRules={priceRules}
      />

      <AdminProductVariantsManager
        productId={product.id}
        productSlug={product.slug}
        productName={product.name}
        productSku={product.sku}
        productClassId={product.class_id}
        priceRules={priceRules}
        activeYuanRate={activeYuanRate}
        initialVariants={initialVariants}
        initialError={!variantsRes.success ? variantsRes.error : null}
      />
    </div>
  );
}
