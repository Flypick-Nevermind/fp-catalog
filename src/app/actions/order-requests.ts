"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import type {
  OrderRequestInput,
  OrderRequestLinkInput,
  OrderRequestLinkOut,
  OrderRequestOut,
} from "@/lib/order-requests";

export interface OrderRequestActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

async function requestOrderRequestsApi<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    fallbackError: string;
  }
): Promise<OrderRequestActionResult<T>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${session.accessToken}`,
    };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method: options.method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<T>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || options.fallbackError,
      };
    }

    return {
      success: true,
      data: parsed.data ?? undefined,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function listAdminOrderRequestsAction(): Promise<
  OrderRequestActionResult<OrderRequestOut[]>
> {
  const res = await requestOrderRequestsApi<OrderRequestOut[]>(
    "/admin/order-requests",
    {
      method: "GET",
      fallbackError: "Gagal memuat daftar order request.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function getAdminOrderRequestAction(
  id: string
): Promise<OrderRequestActionResult<OrderRequestOut>> {
  if (!id) {
    return { success: false, error: "ID order request tidak valid." };
  }
  return requestOrderRequestsApi<OrderRequestOut>(
    `/admin/order-requests/${encodeURIComponent(id)}`,
    {
      method: "GET",
      fallbackError: "Gagal memuat detail order request.",
    }
  );
}

export async function createAdminOrderRequestAction(
  input: OrderRequestInput
): Promise<OrderRequestActionResult<OrderRequestOut>> {
  if (!input.cust_name.trim() || !input.cust_number.trim()) {
    return {
      success: false,
      error: "Nama dan nomor HP customer wajib diisi.",
    };
  }

  const res = await requestOrderRequestsApi<OrderRequestOut>(
    "/admin/order-requests",
    {
      method: "POST",
      body: {
        cust_name: input.cust_name.trim(),
        cust_number: input.cust_number.trim(),
        is_lock: Boolean(input.is_lock),
        links: (input.links || []).map((l) => ({
          url_link: l.url_link.trim(),
          description: (l.description || "").trim(),
          qty: Math.max(1, Math.trunc(Number(l.qty) || 1)),
          ...(l.name?.trim() ? { name: l.name.trim() } : {}),
          ...(l.price != null ? { price: Math.trunc(Number(l.price)) } : {}),
          ...(l.product_class_id ? { product_class_id: l.product_class_id } : {}),
        })),
      },
      fallbackError: "Gagal membuat order request.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/order-requests");
  }
  return res;
}

export async function updateAdminOrderRequestAction(
  id: string,
  input: OrderRequestInput
): Promise<OrderRequestActionResult<OrderRequestOut>> {
  if (!id || !input.cust_name.trim() || !input.cust_number.trim()) {
    return {
      success: false,
      error: "ID, nama customer, dan nomor HP wajib diisi.",
    };
  }

  const res = await requestOrderRequestsApi<OrderRequestOut>(
    `/admin/order-requests/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: {
        cust_name: input.cust_name.trim(),
        cust_number: input.cust_number.trim(),
        is_lock: Boolean(input.is_lock),
      },
      fallbackError: "Gagal memperbarui order request.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/order-requests");
    revalidatePath(`/admin/order-requests/${id}`);
  }
  return res;
}

export async function deleteAdminOrderRequestAction(
  id: string
): Promise<OrderRequestActionResult> {
  if (!id) {
    return { success: false, error: "ID order request tidak valid." };
  }
  const res = await requestOrderRequestsApi(
    `/admin/order-requests/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus order request.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/order-requests");
  }
  return res;
}

export async function listAdminOrderRequestLinksAction(
  orderRequestId?: string
): Promise<OrderRequestActionResult<OrderRequestLinkOut[]>> {
  const qs = orderRequestId
    ? `?order_request_id=${encodeURIComponent(orderRequestId)}`
    : "";
  const res = await requestOrderRequestsApi<OrderRequestLinkOut[]>(
    `/admin/order-request-links${qs}`,
    {
      method: "GET",
      fallbackError: "Gagal memuat daftar link request.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function createAdminOrderRequestLinkAction(
  input: OrderRequestLinkInput
): Promise<OrderRequestActionResult<OrderRequestLinkOut>> {
  if (!input.order_request_id || !input.url_link.trim()) {
    return {
      success: false,
      error: "Order request dan URL link wajib diisi.",
    };
  }

  const res = await requestOrderRequestsApi<OrderRequestLinkOut>(
    "/admin/order-request-links",
    {
      method: "POST",
      body: {
        order_request_id: input.order_request_id,
        url_link: input.url_link.trim(),
        description: (input.description || "").trim(),
        qty: Math.max(1, Math.trunc(Number(input.qty) || 1)),
        ...(input.name?.trim() ? { name: input.name.trim() } : {}),
        ...(input.price != null ? { price: Math.trunc(Number(input.price)) } : {}),
        ...(input.product_class_id
          ? { product_class_id: input.product_class_id }
          : {}),
      },
      fallbackError: "Gagal menambahkan link request.",
    }
  );
  if (res.success) {
    revalidatePath(`/admin/order-requests/${input.order_request_id}`);
  }
  return res;
}

export async function updateAdminOrderRequestLinkAction(
  id: string,
  input: OrderRequestLinkInput
): Promise<OrderRequestActionResult<OrderRequestLinkOut>> {
  if (!id || !input.url_link.trim()) {
    return {
      success: false,
      error: "ID link dan URL wajib diisi.",
    };
  }

  const res = await requestOrderRequestsApi<OrderRequestLinkOut>(
    `/admin/order-request-links/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: {
        ...(input.order_request_id
          ? { order_request_id: input.order_request_id }
          : {}),
        url_link: input.url_link.trim(),
        description: (input.description || "").trim(),
        qty: Math.max(1, Math.trunc(Number(input.qty) || 1)),
        name: (input.name || "").trim(),
        ...(input.price != null && Number.isFinite(input.price)
          ? { price: Math.trunc(Number(input.price)) }
          : {}),
        ...(input.product_class_id
          ? { product_class_id: input.product_class_id }
          : {}),
      },
      fallbackError: "Gagal memperbarui link request.",
    }
  );
  if (res.success && input.order_request_id) {
    revalidatePath(`/admin/order-requests/${input.order_request_id}`);
  }
  return res;
}

export async function deleteAdminOrderRequestLinkAction(
  id: string,
  orderRequestId?: string
): Promise<OrderRequestActionResult> {
  if (!id) {
    return { success: false, error: "ID link request tidak valid." };
  }
  const res = await requestOrderRequestsApi(
    `/admin/order-request-links/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus link request.",
    }
  );
  if (res.success && orderRequestId) {
    revalidatePath(`/admin/order-requests/${orderRequestId}`);
  }
  return res;
}
