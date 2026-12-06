"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";

export interface OrderStatusItem {
  id: string;
  code: string;
  name: string;
  sort_order?: number;
  is_default?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OrderStatusActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listOrderStatusesAction(): Promise<
  OrderStatusActionResult<OrderStatusItem[]>
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/order-statuses`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<OrderStatusItem[]>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar status order.",
      };
    }

    const items = Array.isArray(parsed.data) ? parsed.data : [];
    items.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    return {
      success: true,
      data: items,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createOrderStatusAction(input: {
  code: string;
  name: string;
}): Promise<OrderStatusActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (session.user.role !== "superadmin") {
    return {
      success: false,
      error: "Hanya superadmin yang dapat menambah status order.",
    };
  }

  const code = input.code.trim().toLowerCase();
  const name = input.name.trim();

  if (!code || !name) {
    return {
      success: false,
      error: "Code dan nama status wajib diisi.",
    };
  }
  if (code.length > 40) {
    return {
      success: false,
      error: "Code status maksimal 40 karakter.",
    };
  }
  if (!/^[a-z0-9_-]+$/.test(code)) {
    return {
      success: false,
      error: "Code hanya boleh berisi huruf kecil, angka, underscore (_), atau strip (-).",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/order-statuses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ code, name }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menambahkan status order.",
      };
    }

    revalidatePath("/admin/order-statuses");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/new");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function renameOrderStatusAction(
  id: string,
  name: string
): Promise<OrderStatusActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (session.user.role !== "superadmin") {
    return {
      success: false,
      error: "Hanya superadmin yang dapat mengubah nama status.",
    };
  }

  const trimmedName = name.trim();
  if (!id || !trimmedName) {
    return {
      success: false,
      error: "Nama status wajib diisi.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/order-statuses/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({ name: trimmedName }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengubah nama status.",
      };
    }

    revalidatePath("/admin/order-statuses");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/new");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function reorderOrderStatusesAction(
  statusIds: string[]
): Promise<OrderStatusActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (session.user.role !== "superadmin") {
    return {
      success: false,
      error: "Hanya superadmin yang dapat mengurutkan status.",
    };
  }

  if (!Array.isArray(statusIds) || statusIds.length === 0) {
    return {
      success: false,
      error: "Daftar ID status tidak valid.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/order-statuses/reorder`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ status_ids: statusIds }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menyimpan urutan status.",
      };
    }

    revalidatePath("/admin/order-statuses");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/new");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function setDefaultOrderStatusAction(
  id: string
): Promise<OrderStatusActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (session.user.role !== "superadmin") {
    return {
      success: false,
      error: "Hanya superadmin yang dapat menetapkan status default.",
    };
  }

  if (!id) {
    return { success: false, error: "ID status tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/order-statuses/${encodeURIComponent(id)}/default`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menetapkan status default.",
      };
    }

    revalidatePath("/admin/order-statuses");
    revalidatePath("/admin/orders");
    revalidatePath("/admin/orders/new");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
