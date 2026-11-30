import React from "react";
import { getAdminSession } from "@/app/actions/auth";
import AdminShell from "@/components/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();

  return <AdminShell user={session?.user ?? null}>{children}</AdminShell>;
}
