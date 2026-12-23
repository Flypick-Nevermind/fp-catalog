import React from "react";
import type { Metadata } from "next";
import { getAdminSession } from "@/app/actions/auth";
import { listAdminOrderPaymentsAction } from "@/app/actions/order-payments";
import AdminShell from "@/components/organisms/AdminShell";

export const metadata: Metadata = {
  manifest: null,
  appleWebApp: false,
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  let initialWaitingApprovalCount = 0;

  if (session?.user?.role === "superadmin") {
    try {
      const res = await listAdminOrderPaymentsAction({
        approval: "waiting_approval",
      });
      if (res.success && Array.isArray(res.data)) {
        initialWaitingApprovalCount = res.data.length;
      }
    } catch {
      initialWaitingApprovalCount = 0;
    }
  }

  return (
    <AdminShell
      user={session?.user ?? null}
      initialWaitingApprovalCount={initialWaitingApprovalCount}
    >
      {children}
    </AdminShell>
  );
}
