import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { ShieldAlert } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import { listThirdPartiesAction } from "@/app/actions/third-parties";
import AdminThirdPartiesManager from "@/components/organisms/AdminThirdPartiesManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminThirdPartiesPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  if (!isSuperAdmin) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-semibold">Akses Dibatasi</p>
          <p className="mt-0.5 text-xs">
            Master Partner / Third Party hanya dapat diakses oleh role{" "}
            <span className="font-mono font-semibold">superadmin</span>.
          </p>
        </div>
      </div>
    );
  }

  const res = await listThirdPartiesAction();

  return (
    <AdminThirdPartiesManager
      initialItems={res.data || []}
      initialError={res.success ? null : res.error || null}
    />
  );
}
