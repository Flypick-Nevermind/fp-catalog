import React from "react";
import Link from "next/link";
import { unstable_noStore as noStore } from "next/cache";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import { listAdminUsersAction } from "@/app/actions/users";
import AdminProfileMenu from "@/components/AdminProfileMenu";
import AdminUsersManager from "@/components/AdminUsersManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminUsersPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  const usersResult = isSuperAdmin
    ? await listAdminUsersAction()
    : { success: false, data: [], error: null };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Topbar Admin */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-2xs ring-1 ring-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/flypick-logo.png"
                alt="Flypick Logo"
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Kelola Admin
              </h1>
              <p className="text-xs text-slate-500">
                Manajemen Akun & Hak Akses
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>

            <AdminProfileMenu user={session?.user ?? null} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {!isSuperAdmin ? (
          <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-semibold">Akses Dibatasi</p>
              <p className="mt-0.5 text-xs">
                Halaman manajemen akun admin hanya dapat diakses oleh akun
                dengan role <span className="font-semibold">superadmin</span>.
              </p>
            </div>
          </div>
        ) : (
          <AdminUsersManager
            initialUsers={usersResult.data || []}
            currentUserEmail={session?.user?.email || ""}
            initialError={usersResult.success ? null : usersResult.error}
          />
        )}
      </main>
    </div>
  );
}
