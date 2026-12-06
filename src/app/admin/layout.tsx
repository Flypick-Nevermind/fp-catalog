import React from "react";
import type { Metadata } from "next";
import { getAdminSession } from "@/app/actions/auth";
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

  return <AdminShell user={session?.user ?? null}>{children}</AdminShell>;
}
