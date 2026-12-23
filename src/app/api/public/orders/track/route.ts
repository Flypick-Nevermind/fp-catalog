import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import {
  isValidOrderCode,
  isValidPhoneLast4,
  normalizeOrderCode,
  PublicOrderTrackData,
  sanitizePhoneLast4,
  sanitizePublicOrderTrackData,
} from "@/lib/public-orders";

export const dynamic = "force-dynamic";

async function handleTrackLookup(
  request: NextRequest,
  rawOrderId: string,
  rawLast4: string
) {
  const orderId = normalizeOrderCode(rawOrderId);
  const last4 = sanitizePhoneLast4(rawLast4);

  if (!isValidOrderCode(orderId)) {
    return NextResponse.json(
      {
        success: false,
        error: { message: "Format kode order tidak valid." },
      },
      { status: 400 }
    );
  }

  if (!isValidPhoneLast4(last4)) {
    return NextResponse.json(
      {
        success: false,
        error: { message: "4 digit terakhir nomor HP wajib berupa 4 angka." },
      },
      { status: 400 }
    );
  }

  const headers: HeadersInit = {
    accept: "application/json",
  };

  const clientIp = request.headers.get("x-real-ip") || request.ip;
  if (clientIp) {
    headers["X-Forwarded-For"] = clientIp;
  }

  const params = new URLSearchParams({
    order_id: orderId,
    last4,
  });

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/orders/track?${params.toString()}`,
      {
        method: "GET",
        headers,
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<PublicOrderTrackData>(res);
    if (!parsed.ok || !parsed.data) {
      return NextResponse.json(
        {
          success: false,
          error: {
            message:
              res.status === 404
                ? "Order tidak ditemukan atau 4 digit terakhir nomor HP tidak cocok."
                : parsed.errorMessage || "Gagal melacak order.",
          },
        },
        { status: res.status >= 400 ? res.status : 502 }
      );
    }

    const rawId =
      typeof parsed.data.id === "string" ? parsed.data.id.trim() : "";

    let payments: unknown[] = [];
    let paymentReversals: unknown[] = [];

    if (rawId) {
      const paymentQs = `order_id=${encodeURIComponent(rawId)}`;
      const [payResult, revResult] = await Promise.allSettled([
        fetch(`${getApiBaseUrl()}/public/order-payments?${paymentQs}`, {
          method: "GET",
          headers,
          cache: "no-store",
        }),
        fetch(
          `${getApiBaseUrl()}/public/order-payment-reversals?${paymentQs}`,
          {
            method: "GET",
            headers,
            cache: "no-store",
          }
        ),
      ]);

      if (payResult.status === "fulfilled") {
        const payParsed = await parseApiResponse<unknown[]>(payResult.value);
        if (payParsed.ok && Array.isArray(payParsed.data)) {
          payments = payParsed.data;
        }
      }

      if (revResult.status === "fulfilled") {
        const revParsed = await parseApiResponse<unknown[]>(revResult.value);
        if (revParsed.ok && Array.isArray(revParsed.data)) {
          paymentReversals = revParsed.data;
        }
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: sanitizePublicOrderTrackData({
          ...parsed.data,
          payments: payments as PublicOrderTrackData["payments"],
          payment_reversals:
            paymentReversals as PublicOrderTrackData["payment_reversals"],
        }),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { message: "Gagal terhubung ke server pelacakan order." },
      },
      { status: 502 }
    );
  }
}

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const rawOrderId = sp.get("order_id") || sp.get("code") || "";
  const rawLast4 = sp.get("last4") || sp.get("phone_last4") || "";
  return handleTrackLookup(request, rawOrderId, rawLast4);
}

export async function POST(request: NextRequest) {
  let body: {
    order_id?: string;
    code?: string;
    last4?: string;
    phone_last4?: string;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Format permintaan tidak valid." } },
      { status: 400 }
    );
  }

  const rawOrderId = String(body.order_id ?? body.code ?? "");
  const rawLast4 = String(body.last4 ?? body.phone_last4 ?? "");
  return handleTrackLookup(request, rawOrderId, rawLast4);
}
