"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";
import {
  normalizeAdminTncTypeDetail,
  normalizeAdminTncTypes,
  normalizeTncCode,
  TncItemInput,
  TncTypeInput,
  validateTncItemCreateInput,
  validateTncItemUpdateInput,
  validateTncTypeInput,
} from "@/lib/tnc-utils";
import { TncAuditEntry, TncType } from "@/types/database";

export type { TncItemInput, TncTypeInput };

export interface TncActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface TncAuditListResult {
  items: TncAuditEntry[];
  total: number;
  page: number;
  per_page: number;
}

function revalidateTncPaths() {
  revalidateTag("public-tnc");
  revalidatePath("/tnc");
  revalidatePath("/admin/tnc");
}

async function requireSuperAdminToken(): Promise<
  { accessToken: string } | { error: string }
> {
  const session = await getAdminSession();
  if (!session) {
    return { error: "Sesi login telah berakhir. Silakan login kembali." };
  }
  if (session.user.role !== "superadmin") {
    return {
      error: "Hanya superadmin yang dapat mengelola Syarat & Ketentuan (TnC).",
    };
  }
  return { accessToken: session.accessToken };
}

async function fetchAdminTncTypeDetail(
  id: string,
  accessToken: string
): Promise<TncActionResult<TncType>> {
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/types/${encodeURIComponent(id)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat detail tipe TnC.",
      };
    }

    const detail = normalizeAdminTncTypeDetail(parsed.data, id);
    if (!detail) {
      return {
        success: false,
        error: "Format detail tipe TnC tidak valid.",
      };
    }

    return { success: true, data: detail };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function getAdminTncTypeDetailAction(
  id: string
): Promise<TncActionResult<TncType>> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }
  if (!id?.trim()) {
    return { success: false, error: "ID tipe TnC tidak valid." };
  }
  return fetchAdminTncTypeDetail(id, auth.accessToken);
}

export async function listAdminTncAction(): Promise<TncActionResult<TncType[]>> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/tnc`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${auth.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar Syarat & Ketentuan.",
      };
    }

    const baseTypes = normalizeAdminTncTypes(parsed.data);
    // GET /admin/tnc mengembalikan ringkasan tipe; ambil semua item (termasuk disabled) dari GET /admin/tnc/types/{id}
    const hydratedTypes = await Promise.all(
      baseTypes.map(async (typeItem) => {
        if (!typeItem.id || typeItem.items.length > 0) {
          return typeItem;
        }
        const detailRes = await fetchAdminTncTypeDetail(
          typeItem.id,
          auth.accessToken
        );
        return detailRes.success && detailRes.data ? detailRes.data : typeItem;
      })
    );

    return {
      success: true,
      data: hydratedTypes,
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createTncTypeAction(
  input: TncTypeInput
): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  const validationError = validateTncTypeInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const payload: Record<string, unknown> = {
    code: normalizeTncCode(input.code),
    name: input.name.trim(),
  };
  if (input.description?.trim()) {
    payload.description = input.description.trim();
  }
  if (input.sort_order !== undefined && Number.isFinite(input.sort_order)) {
    payload.sort_order = Math.trunc(input.sort_order);
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/tnc/types`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat tipe TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateTncTypeAction(
  id: string,
  input: TncTypeInput
): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  const validationError = validateTncTypeInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const payload: Record<string, unknown> = {
    code: normalizeTncCode(input.code),
    name: input.name.trim(),
    description: (input.description ?? "").trim(),
  };
  if (input.sort_order !== undefined && Number.isFinite(input.sort_order)) {
    payload.sort_order = Math.trunc(input.sort_order);
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/types/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.accessToken}`,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui tipe TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteTncTypeAction(id: string): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/types/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error:
          parsed.status === 409
            ? parsed.errorMessage ||
              "Tipe TnC tidak dapat dihapus karena masih memiliki item."
            : parsed.errorMessage || "Gagal menghapus tipe TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createTncItemAction(
  typeId: string,
  input: TncItemInput
): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  if (!typeId?.trim()) {
    return { success: false, error: "Tipe TnC tidak valid." };
  }

  const validationError = validateTncItemCreateInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const payload: Record<string, unknown> = {
    title: input.title.trim(),
    body: (input.body ?? "").trim(),
    enabled: input.enabled ?? true,
  };
  if (input.sort_order !== undefined && Number.isFinite(input.sort_order)) {
    payload.sort_order = Math.trunc(input.sort_order);
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/types/${encodeURIComponent(typeId)}/items`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.accessToken}`,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menambah item TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateTncItemAction(
  itemId: string,
  input: Partial<TncItemInput>
): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  const validationError = validateTncItemUpdateInput(input);
  if (validationError) {
    return { success: false, error: validationError };
  }

  const payload: Record<string, unknown> = {};
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.body !== undefined) payload.body = input.body.trim();
  if (input.enabled !== undefined) payload.enabled = Boolean(input.enabled);
  if (input.sort_order !== undefined && Number.isFinite(input.sort_order)) {
    payload.sort_order = Math.trunc(input.sort_order);
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/items/${encodeURIComponent(itemId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.accessToken}`,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui item TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteTncItemAction(
  itemId: string
): Promise<TncActionResult> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/items/${encodeURIComponent(itemId)}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal menghapus item TnC.",
      };
    }

    revalidateTncPaths();
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function listAdminTncAuditAction(params?: {
  target?: "type" | "item" | "";
  page?: number;
  per_page?: number;
}): Promise<TncActionResult<TncAuditListResult>> {
  const auth = await requireSuperAdminToken();
  if ("error" in auth) {
    return { success: false, error: auth.error };
  }

  const sp = new URLSearchParams();
  if (params?.target) sp.set("target", params.target);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.per_page) sp.set("per_page", String(params.per_page));
  const qs = sp.toString();

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/tnc/audit${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<Partial<TncAuditListResult>>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat riwayat audit TnC.",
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
