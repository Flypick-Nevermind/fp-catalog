import { NextRequest, NextResponse } from "next/server";
import type { OrderRequestOut } from "@/lib/order-requests";
import { proxyPublicApi } from "@/lib/public-proxy";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: { number: string } }
) {
  const num = params.number?.trim();
  if (!num) {
    return NextResponse.json(
      { success: false, error: { message: "Nomor HP wajib diisi." } },
      { status: 400 }
    );
  }

  return proxyPublicApi<OrderRequestOut[]>(
    `/public/order-requests/by-number/${encodeURIComponent(num)}`,
    {
      method: "GET",
      fallbackError: "Gagal mencari request order.",
    }
  );
}
