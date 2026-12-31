import { NextRequest, NextResponse } from "next/server";
import type { OrderRequestOut } from "@/lib/order-requests";
import { proxyPublicApi } from "@/lib/public-proxy";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  return proxyPublicApi<OrderRequestOut>("/public/order-requests", {
    method: "POST",
    body,
    fallbackError: "Gagal membuat request order.",
  });
}
