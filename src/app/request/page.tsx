import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import PublicOrderRequestClient from "@/components/organisms/PublicOrderRequestClient";

const storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK";

export const metadata: Metadata = {
  title: `Request by Link — ${storeName}`,
  description: `Ajukan titip beli produk dari link toko luar negeri (Taobao, 1688, dll), pantau estimasi harga dari admin, dan konversi jadi order resmi ${storeName}.`,
};

export default function PublicRequestByLinkPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          <span>Memuat halaman Request by Link...</span>
        </div>
      }
    >
      <PublicOrderRequestClient storeName={storeName} />
    </Suspense>
  );
}
