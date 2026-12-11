import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { listAdminProductClassesAction } from "@/app/actions/product-classes";
import { listAdminPriceRulesAction } from "@/app/actions/price-rules";
import AdminPriceRulesManager from "@/components/organisms/AdminPriceRulesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface AdminPriceRulesPageProps {
  searchParams?: {
    class_id?: string;
  };
}

export default async function AdminPriceRulesPage({
  searchParams,
}: AdminPriceRulesPageProps) {
  noStore();
  const [classesRes, rulesRes] = await Promise.all([
    listAdminProductClassesAction(),
    listAdminPriceRulesAction(),
  ]);

  const errorMessage = !classesRes.success
    ? classesRes.error
    : !rulesRes.success
      ? rulesRes.error
      : null;

  return (
    <AdminPriceRulesManager
      initialClasses={classesRes.data || []}
      initialRules={rulesRes.data || []}
      initialClassId={searchParams?.class_id}
      initialError={errorMessage}
    />
  );
}
