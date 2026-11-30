import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { AlertCircle } from "lucide-react";
import { createSupabaseAdmin } from "@/lib/supabase";
import AdminProductTable from "@/components/AdminProductTable";
import { Category, Product } from "@/types/database";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminDashboardPage() {
  noStore();
  let products: Product[] = [];
  let categories: Category[] = [];
  let dbError: string | null = null;

  try {
    const supabase = createSupabaseAdmin();
    const [
      { data: productsData, error: productsErr },
      { data: categoriesData },
    ] = await Promise.all([
      supabase
        .from("products")
        .select(
          `
          *,
          categories (id, name, slug, parent_id),
          product_images (id, product_id, image_url, is_primary, order_index)
        `
        )
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("categories")
        .select("*")
        .order("name", { ascending: true }),
    ]);

    if (productsErr) {
      dbError = productsErr.message;
    } else {
      products = (productsData as Product[]) || [];
      categories = (categoriesData as Category[]) || [];
    }
  } catch (err) {
    dbError =
      err instanceof Error
        ? err.message
        : "Konfigurasi Supabase belum lengkap.";
  }

  return (
    <div className="space-y-8">
      {dbError && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Perhatian Konfigurasi Database</p>
            <p className="mt-0.5 text-xs">{dbError}</p>
          </div>
        </div>
      )}

      {/* Card Statistik Interaktif + Tabel Daftar Produk */}
      <AdminProductTable products={products} categories={categories} />
    </div>
  );
}
