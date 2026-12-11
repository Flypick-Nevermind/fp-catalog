import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import AdminProductClassesManager from "@/components/organisms/AdminProductClassesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminProductClassesPage() {
  noStore();
  const res = await listAdminProductClassesAction();

  return (
    <AdminProductClassesManager
      initialClasses={res.data || []}
      initialError={res.success ? null : res.error}
    />
  );
}
