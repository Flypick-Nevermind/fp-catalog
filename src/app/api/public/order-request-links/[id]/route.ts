import { NextRequest, NextResponse } from "next/server";
import type { OrderRequestLinkOut } from "@/lib/order-requests";
import { proxyPublicApi } from "@/lib/public-proxy";

export const dynamic = "force-dynamic";

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Payload JSON tidak valid." } },
      { status: 400 }
    );
  }

  return proxyPublicApi<OrderRequestLinkOut>(
    `/public/order-request-links/${encodeURIComponent(params.id)}`,
    {
      method: "PUT",
      body,
      fallbackError: "Gagal memperbarui qty link.",
    }
  );
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  return proxyPublicApi(
    `/public/order-request-links/${encodeURIComponent(params.id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus link dari request.",
    }
  );
}
