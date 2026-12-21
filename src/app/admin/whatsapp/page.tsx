import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import {
  getWhatsAppQrAction,
  getWhatsAppStatusAction,
} from "@/app/actions/whatsapp";
import AdminWhatsAppManager from "@/components/organisms/AdminWhatsAppManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminWhatsAppPage() {
  noStore();

  const [statusRes, qrRes] = await Promise.all([
    getWhatsAppStatusAction(),
    getWhatsAppQrAction(),
  ]);

  const initialError =
    !statusRes.success && !qrRes.success
      ? statusRes.error || qrRes.error || "Gagal terhubung ke WhatsApp Gateway."
      : null;

  return (
    <AdminWhatsAppManager
      initialStatus={statusRes.success ? statusRes.data ?? null : null}
      initialQr={qrRes.success ? qrRes.data ?? null : null}
      initialError={initialError}
    />
  );
}
