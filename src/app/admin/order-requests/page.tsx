import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { listAdminOrderRequestsAction } from "@/app/actions/order-requests";
import AdminOrderRequestsManager from "@/components/organisms/AdminOrderRequestsManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrderRequestsPage() {
  noStore();
  const res = await listAdminOrderRequestsAction();

  return (
    <AdminOrderRequestsManager
      initialItems={res.data || []}
      initialError={res.success ? null : res.error || null}
    />
  );
}
