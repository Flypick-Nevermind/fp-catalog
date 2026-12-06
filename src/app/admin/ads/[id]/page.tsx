import React from "react";
import { notFound } from "next/navigation";
import { getAdminAdDetailAction } from "@/app/actions/ads";
import AdminAdForm from "@/components/organisms/AdminAdForm";

export const dynamic = "force-dynamic";

export default async function AdminEditAdPage({
  params,
}: {
  params: { id: string };
}) {
  const res = await getAdminAdDetailAction(params.id);
  if (!res.success || !res.data) {
    notFound();
  }

  return <AdminAdForm key={res.data.id} initialAd={res.data} />;
}
