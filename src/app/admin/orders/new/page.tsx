import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { listOrderStatusesAction } from "@/app/actions/order-statuses";
import { listAdminUsersAction } from "@/app/actions/users";
import AdminOrderCreateForm from "@/components/organisms/AdminOrderCreateForm";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrderNewPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  const [statusesRes, usersRes] = await Promise.all([
    listOrderStatusesAction(),
    isSuperAdmin
      ? listAdminUsersAction()
      : Promise.resolve({ success: true, data: [] }),
  ]);

  return (
    <AdminOrderCreateForm
      statuses={statusesRes.data || []}
      adminUsers={usersRes.data || []}
      isSuperAdmin={isSuperAdmin}
      currentUserLabel={
        session?.user?.display_name || session?.user?.email || "Admin"
      }
    />
  );
}
