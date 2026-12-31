import { NextRequest } from "next/server";
import type { OrderRequestCheckOut } from "@/lib/order-requests";
import { proxyPublicApi } from "@/lib/public-proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  return proxyPublicApi<OrderRequestCheckOut>(
    `/public/order-requests/check/${encodeURIComponent(params.id)}`,
    {
      method: "GET",
      fallbackError: "Gagal mengecek kesiapan request.",
    }
  );
}
