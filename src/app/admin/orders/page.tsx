import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { listOrdersAction } from "@/app/actions/orders";
import { listOrderStatusesAction } from "@/app/actions/order-statuses";
import {
  listPoBatchOrdersAction,
  listPoBatchesAction,
} from "@/app/actions/po-batches";
import { listAdminUsersAction } from "@/app/actions/users";
import AdminOrdersManager from "@/components/organisms/AdminOrdersManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface AdminOrdersPageProps {
  searchParams?: {
    batch_id?: string;
  };
}

export default async function AdminOrdersPage({
  searchParams,
}: AdminOrdersPageProps) {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";
  const initialBatchId = searchParams?.batch_id?.trim() || "";

  const [ordersRes, statusesRes, usersRes, batchesRes] = await Promise.all([
    initialBatchId
      ? listPoBatchOrdersAction(initialBatchId, { page: 1, per_page: 20 })
      : listOrdersAction({ voided: "active", page: 1, per_page: 20 }),
    listOrderStatusesAction(),
    isSuperAdmin
      ? listAdminUsersAction()
      : Promise.resolve({ success: true, data: [] }),
    listPoBatchesAction({ page: 1, per_page: 100 }),
  ]);

  return (
    <AdminOrdersManager
      initialData={
        ordersRes.data || { items: [], total: 0, page: 1, per_page: 20 }
      }
      initialError={ordersRes.success ? null : ordersRes.error}
      statuses={statusesRes.data || []}
      adminUsers={usersRes.data || []}
      poBatches={batchesRes.data?.items || []}
      initialBatchId={initialBatchId}
      isSuperAdmin={isSuperAdmin}
    />
  );
}
