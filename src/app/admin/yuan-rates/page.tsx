import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { listAdminYuanRatesAction } from "@/app/actions/yuan-rates";
import AdminYuanRatesManager from "@/components/organisms/AdminYuanRatesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminYuanRatesPage() {
  noStore();
  const ratesResult = await listAdminYuanRatesAction();

  return (
    <AdminYuanRatesManager
      initialRates={ratesResult.data || []}
      initialError={ratesResult.success ? null : ratesResult.error}
    />
  );
}
