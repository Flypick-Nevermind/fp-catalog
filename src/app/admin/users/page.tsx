import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { ShieldAlert } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import { listAdminUsersAction } from "@/app/actions/users";
import AdminUsersManager from "@/components/organisms/AdminUsersManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminUsersPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  const usersResult = isSuperAdmin
    ? await listAdminUsersAction()
    : { success: false, data: [], error: null };

  if (!isSuperAdmin) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
        <div>
          <p className="font-semibold">Akses Dibatasi</p>
          <p className="mt-0.5 text-xs">
            Halaman manajemen akun admin hanya dapat diakses oleh akun dengan
            role <span className="font-semibold">superadmin</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <AdminUsersManager
      initialUsers={usersResult.data || []}
      currentUserEmail={session?.user?.email || ""}
      initialError={usersResult.success ? null : usersResult.error}
    />
  );
}
