import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { listOrdersAction } from "@/app/actions/orders";
import { listOrderStatusesAction } from "@/app/actions/order-statuses";
import { listAdminUsersAction } from "@/app/actions/users";
import AdminOrdersManager from "@/components/organisms/AdminOrdersManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrdersPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  const [ordersRes, statusesRes, usersRes] = await Promise.all([
    listOrdersAction({ voided: "false", page: 1, per_page: 20 }),
    listOrderStatusesAction(),
    isSuperAdmin
      ? listAdminUsersAction()
      : Promise.resolve({ success: true, data: [] }),
  ]);

  return (
    <AdminOrdersManager
      initialData={
        ordersRes.data || { items: [], total: 0, page: 1, per_page: 20 }
      }
      initialError={ordersRes.success ? null : ordersRes.error}
      statuses={statusesRes.data || []}
      adminUsers={usersRes.data || []}
      isSuperAdmin={isSuperAdmin}
    />
  );
}
