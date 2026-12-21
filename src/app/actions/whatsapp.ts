"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import {
  validateWhatsAppSendInput,
  type WhatsAppQrInfo,
  type WhatsAppSendResult,
  type WhatsAppStatusInfo,
} from "@/lib/whatsapp-utils";

export interface WhatsAppActionResult<T = unknown> {
  success: boolean;
  data?: T;
  status?: number;
  error?: string;
}

async function callAdminWhatsAppApi<T>(
  path: string,
  options?: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    fallbackError: string;
  }
): Promise<WhatsAppActionResult<T>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      status: 401,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const method = options?.method ?? "GET";
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        ...(options?.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<T>(res);
    if (!parsed.ok) {
      let friendlyError = parsed.errorMessage || options?.fallbackError;
      if (res.status === 409) {
        friendlyError =
          parsed.errorMessage ||
          "WhatsApp belum terhubung/login. Silakan scan QR di menu Pengaturan > WhatsApp terlebih dahulu.";
      }
      return {
        success: false,
        status: res.status,
        error: friendlyError,
      };
    }

    return {
      success: true,
      status: res.status,
      data: parsed.data ?? undefined,
    };
  } catch {
    return {
      success: false,
      status: 502,
      error: "Gagal terhubung ke server WhatsApp Gateway.",
    };
  }
}

export async function getWhatsAppStatusAction(): Promise<
  WhatsAppActionResult<WhatsAppStatusInfo>
> {
  return callAdminWhatsAppApi<WhatsAppStatusInfo>("/admin/whatsapp/status", {
    fallbackError: "Gagal memuat status WhatsApp.",
  });
}

export async function getWhatsAppQrAction(): Promise<
  WhatsAppActionResult<WhatsAppQrInfo>
> {
  return callAdminWhatsAppApi<WhatsAppQrInfo>("/admin/whatsapp/qr", {
    fallbackError: "Gagal memuat QR pairing WhatsApp.",
  });
}

export async function sendWhatsAppMessageAction(input: {
  to: string;
  message: string;
}): Promise<WhatsAppActionResult<WhatsAppSendResult>> {
  const validated = validateWhatsAppSendInput(input.to, input.message);
  if (!validated.ok) {
    return { success: false, status: 400, error: validated.error };
  }

  return callAdminWhatsAppApi<WhatsAppSendResult>("/admin/whatsapp/send", {
    method: "POST",
    body: {
      to: validated.to,
      message: validated.message,
    },
    fallbackError: "Gagal mengirim pesan WhatsApp.",
  });
}

export async function logoutWhatsAppAction(): Promise<
  WhatsAppActionResult<unknown>
> {
  const res = await callAdminWhatsAppApi("/admin/whatsapp/logout", {
    method: "POST",
    fallbackError: "Gagal memutuskan sesi WhatsApp.",
  });

  if (res.success) {
    revalidatePath("/admin/whatsapp");
  }
  return res;
}
