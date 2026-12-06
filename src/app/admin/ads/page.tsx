import React from "react";
import { listAdminAdsAction } from "@/app/actions/ads";
import AdminAdsManager from "@/components/organisms/AdminAdsManager";

export const dynamic = "force-dynamic";

export default async function AdminAdsPage() {
  const res = await listAdminAdsAction("all");
  return (
    <AdminAdsManager
      initialAds={res.data || []}
      initialError={res.success ? null : res.error}
    />
  );
}
