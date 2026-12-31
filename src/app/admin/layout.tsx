import React from "react";
import type { Metadata } from "next";
import { getAdminSession } from "@/app/actions/auth";
import { listAdminOrderPaymentsAction } from "@/app/actions/order-payments";
import { listAdminOrderRequestsAction } from "@/app/actions/order-requests";
import AdminShell from "@/components/organisms/AdminShell";
import { countOrderRequestsNeedingPricing } from "@/lib/order-requests";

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
  let initialPendingRequestsCount = 0;

  if (session?.user) {
    try {
      const [paymentsRes, requestsRes] = await Promise.all([
        session.user.role === "superadmin"
          ? listAdminOrderPaymentsAction({ approval: "waiting_approval" })
          : Promise.resolve(null),
        listAdminOrderRequestsAction(),
      ]);

      if (paymentsRes?.success && Array.isArray(paymentsRes.data)) {
        initialWaitingApprovalCount = paymentsRes.data.length;
      }
      if (requestsRes.success && Array.isArray(requestsRes.data)) {
        initialPendingRequestsCount = countOrderRequestsNeedingPricing(
          requestsRes.data
        );
      }
    } catch {
      initialWaitingApprovalCount = 0;
      initialPendingRequestsCount = 0;
    }
  }

  return (
    <AdminShell
      user={session?.user ?? null}
      initialWaitingApprovalCount={initialWaitingApprovalCount}
      initialPendingRequestsCount={initialPendingRequestsCount}
    >
      {children}
    </AdminShell>
  );
}
