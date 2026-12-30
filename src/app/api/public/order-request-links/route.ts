import { NextRequest, NextResponse } from "next/server";
import type { OrderRequestLinkOut } from "@/lib/order-requests";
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

  return proxyPublicApi<OrderRequestLinkOut>("/public/order-request-links", {
    method: "POST",
    body,
    fallbackError: "Gagal menambahkan link ke request.",
  });
}
