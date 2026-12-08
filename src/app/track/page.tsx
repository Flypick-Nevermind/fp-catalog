import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import PublicOrderTracker from "@/components/organisms/PublicOrderTracker";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";

export const metadata: Metadata = {
  title: `Lacak Order — ${storeName}`,
  description: `Pantau status pesanan, riwayat pengiriman, dan rincian tagihan ${storeName} secara real-time menggunakan kode order.`,
};

export default function PublicTrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          <span>Memuat halaman pelacakan order...</span>
        </div>
      }
    >
      <PublicOrderTracker storeName={storeName} />
    </Suspense>
  );
}
