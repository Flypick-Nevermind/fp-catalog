import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import {
  normalizeOrderPayment,
  validatePaymentProofFile,
} from "@/lib/payment-utils";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: { id: string } }
) {
  const paymentId = context.params?.id?.trim() || "";
  if (!paymentId || !/^[A-Za-z0-9_-]{3,64}$/.test(paymentId)) {
    return NextResponse.json(
      {
        success: false,
        error: { message: "ID tagihan pembayaran tidak valid." },
      },
      { status: 400 }
    );
  }

  try {
    const incoming = await request.formData();
    const file = incoming.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          error: { message: "File bukti pembayaran wajib dipilih." },
        },
        { status: 400 }
      );
    }

    const validation = validatePaymentProofFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.ok) {
      return NextResponse.json(
        { success: false, error: { message: validation.error } },
        { status: 400 }
      );
    }

    const forwardFormData = new FormData();
    forwardFormData.append("file", file, file.name);

    const headers: HeadersInit = {};
    const clientIp = request.headers.get("x-real-ip") || request.ip;
    if (clientIp) {
      headers["X-Forwarded-For"] = clientIp;
    }

    const res = await fetch(
      `${getApiBaseUrl()}/public/order-payments/${encodeURIComponent(paymentId)}/image`,
      {
        method: "POST",
        headers,
        body: forwardFormData,
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return NextResponse.json(
        {
          success: false,
          error: {
            message: parsed.errorMessage || "Gagal mengunggah bukti pembayaran.",
          },
        },
        { status: res.status >= 400 ? res.status : 502 }
      );
    }

    const item = normalizeOrderPayment(parsed.data);

    return NextResponse.json(
      {
        success: true,
        data: {
          id: item.id,
          order_id: item.order_id,
          ...(item.order_code ? { order_code: item.order_code } : {}),
          ...(item.payment_type_label
            ? { payment_type_label: item.payment_type_label }
            : {}),
          ...(item.bank_name ? { bank_name: item.bank_name } : {}),
          ...(item.bank_code ? { bank_code: item.bank_code } : {}),
          ...(item.account_name ? { account_name: item.account_name } : {}),
          ...(item.account_number
            ? { account_number: item.account_number }
            : {}),
          amount: item.amount,
          ...(item.image_url ? { image_url: item.image_url } : {}),
          approval_status: item.approval_status,
          ...(item.approval_note ? { approval_note: item.approval_note } : {}),
          ...(item.created_at ? { created_at: item.created_at } : {}),
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { message: "Gagal memproses upload bukti pembayaran." },
      },
      { status: 502 }
    );
  }
}
