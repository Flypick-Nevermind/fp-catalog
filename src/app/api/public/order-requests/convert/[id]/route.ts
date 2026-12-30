import { NextRequest } from "next/server";
import type { OrderRequestConvertOut } from "@/lib/order-requests";
import { proxyPublicApi } from "@/lib/public-proxy";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  return proxyPublicApi<OrderRequestConvertOut>(
    `/public/order-requests/convert/${encodeURIComponent(params.id)}`,
    {
      method: "POST",
      fallbackError: "Gagal mengonversi request menjadi order.",
    }
  );
}
