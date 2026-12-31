import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { getAdminOrderRequestAction } from "@/app/actions/order-requests";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import AdminOrderRequestDetail from "@/components/organisms/AdminOrderRequestDetail";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrderRequestDetailPage({
  params,
}: {
  params: { id: string };
}) {
  noStore();
  const [reqRes, classesRes, activeYuanRate] = await Promise.all([
    getAdminOrderRequestAction(params.id),
    listAdminProductClassesAction(),
    fetchPublicActiveYuanRate(),
  ]);

  if (!reqRes.success || !reqRes.data) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="font-semibold">Order Request Tidak Ditemukan</p>
            <p className="mt-0.5 text-xs">
              {reqRes.error || "Gagal memuat detail order request."}
            </p>
          </div>
        </div>
        <Link
          href="/admin/order-requests"
          className="inline-block text-xs font-semibold text-slate-700 underline dark:text-slate-300"
        >
          Kembali ke Daftar Request
        </Link>
      </div>
    );
  }

  return (
    <AdminOrderRequestDetail
      initialRequest={reqRes.data}
      productClasses={classesRes.data || []}
      activeYuanRate={activeYuanRate}
    />
  );
}
