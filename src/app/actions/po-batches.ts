"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import type { PoBatchOut } from "@/lib/po-batch";
import type { OrderListResponse, OrderOut } from "@/app/actions/orders";

export interface PoBatchListData {
  items: PoBatchOut[];
  total: number;
  page: number;
  per_page: number;
}

export interface PoBatchActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listPoBatchesAction(params?: {
  page?: number;
  per_page?: number;
  status?: "active" | "past" | "";
}): Promise<PoBatchActionResult<PoBatchListData>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.per_page) sp.set("per_page", String(params.per_page));
  if (params?.status) sp.set("status", params.status);

  const query = sp.toString();

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/po-batches${query ? `?${query}` : ""}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<PoBatchListData>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar jadwal PO.",
      };
    }

    return {
      success: true,
      data: {
        items: Array.isArray(parsed.data.items) ? parsed.data.items : [],
        total: Number(parsed.data.total ?? 0),
        page: Number(parsed.data.page ?? params?.page ?? 1),
        per_page: Number(parsed.data.per_page ?? params?.per_page ?? 20),
      },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createPoBatchAction(input: {
  title: string;
  description?: string;
  end_date: string;
}): Promise<PoBatchActionResult<PoBatchOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const title = input.title.trim();
  const description = input.description?.trim() ?? "";
  const endDate = input.end_date.trim();

  if (!title) {
    return { success: false, error: "Judul PO batch wajib diisi." };
  }
  if (!endDate) {
    return { success: false, error: "Tanggal tutup PO wajib diisi." };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/po-batches`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        title,
        description,
        end_date: endDate,
      }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<PoBatchOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat PO batch.",
      };
    }

    revalidatePath("/admin/po-batches");
    revalidatePath("/catalog");
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updatePoBatchAction(
  id: string,
  input: {
    title: string;
    description?: string;
    end_date: string;
  }
): Promise<PoBatchActionResult<PoBatchOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const title = input.title.trim();
  const description = input.description?.trim() ?? "";
  const endDate = input.end_date.trim();

  if (!id || !title || !endDate) {
    return {
      success: false,
      error: "ID, judul, dan tanggal tutup PO wajib diisi.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/po-batches/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          title,
          description,
          end_date: endDate,
        }),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<PoBatchOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui PO batch.",
      };
    }

    revalidatePath("/admin/po-batches");
    revalidatePath("/catalog");
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deletePoBatchAction(
  id: string
): Promise<PoBatchActionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!id) {
    return { success: false, error: "ID PO batch tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/po-batches/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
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
        error: parsed.errorMessage || "Gagal menghapus PO batch.",
      };
    }

    revalidatePath("/admin/po-batches");
    revalidatePath("/catalog");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function getPoBatchAction(
  id: string
): Promise<PoBatchActionResult<PoBatchOut>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }
  if (!id) {
    return { success: false, error: "ID PO batch tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/po-batches/${encodeURIComponent(id)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<PoBatchOut>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat detail PO batch.",
      };
    }

    return { success: true, data: parsed.data };
  } catch {
    return { success: false, error: "Gagal terhubung ke server." };
  }
}

export async function listPoBatchOrdersAction(
  batchId: string,
  params?: { page?: number; per_page?: number }
): Promise<PoBatchActionResult<OrderListResponse>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  if (!batchId) {
    return { success: false, error: "ID PO batch tidak valid." };
  }

  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.per_page) sp.set("per_page", String(params.per_page));
  const query = sp.toString();

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/po-batches/${encodeURIComponent(batchId)}/orders${
        query ? `?${query}` : ""
      }`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<OrderListResponse>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar order pada batch ini.",
      };
    }

    return {
      success: true,
      data: {
        items: Array.isArray(parsed.data.items) ? parsed.data.items : [],
        total: Number(parsed.data.total ?? 0),
        page: Number(parsed.data.page ?? params?.page ?? 1),
        per_page: Number(parsed.data.per_page ?? params?.per_page ?? 20),
      },
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

/**
 * Mengambil seluruh order pada suatu PO batch dengan pagination otomatis.
 */
export async function listAllPoBatchOrdersAction(
  batchId: string
): Promise<PoBatchActionResult<OrderOut[]>> {
  const all: OrderOut[] = [];
  let page = 1;
  let total = Infinity;

  while (all.length < total) {
    const res = await listPoBatchOrdersAction(batchId, {
      page,
      per_page: 100,
    });
    if (!res.success || !res.data) {
      return {
        success: false,
        error: res.error || "Gagal memuat daftar order pada batch ini.",
      };
    }
    const chunk = res.data.items || [];
    all.push(...chunk);
    total = res.data.total ?? chunk.length;
    if (chunk.length === 0 || chunk.length < 100) break;
    page += 1;
  }

  return { success: true, data: all };
}
