import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { listPoBatchesAction } from "@/app/actions/po-batches";
import AdminPoBatchesManager from "@/components/organisms/AdminPoBatchesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPoBatchesPage() {
  noStore();
  const [session, result] = await Promise.all([
    getAdminSession(),
    listPoBatchesAction({ page: 1, per_page: 50 }),
  ]);

  return (
    <AdminPoBatchesManager
      initialItems={result.data?.items || []}
      initialTotal={result.data?.total || 0}
      initialError={result.success ? null : result.error}
      isSuperAdmin={session?.user?.role === "superadmin"}
    />
  );
}
