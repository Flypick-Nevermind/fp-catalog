"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";

export interface ThirdPartyDataPair {
  key: string;
  value: string;
}

export interface ThirdPartyOut {
  id: string;
  name: string;
  phone: string;
  description: string;
  data: ThirdPartyDataPair[];
  created_at: string;
  updated_at: string;
}

export interface ThirdPartyInput {
  name: string;
  phone?: string;
  description?: string;
  data?: ThirdPartyDataPair[];
}

export interface ThirdPartyActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

async function requestThirdPartyApi<T>(
  path: string,
  options: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    fallbackError: string;
  }
): Promise<ThirdPartyActionResult<T>> {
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
      error: "Hanya superadmin yang dapat mengelola third party partner.",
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

function normalizeThirdPartyInput(input: ThirdPartyInput) {
  const pairs = (input.data || [])
    .map((p) => ({
      key: p.key.trim(),
      value: p.value.trim(),
    }))
    .filter((p) => p.key !== "" || p.value !== "");

  return {
    name: input.name.trim(),
    phone: (input.phone || "").trim(),
    description: (input.description || "").trim(),
    data: pairs,
  };
}

export async function listThirdPartiesAction(): Promise<
  ThirdPartyActionResult<ThirdPartyOut[]>
> {
  const res = await requestThirdPartyApi<ThirdPartyOut[]>(
    "/admin/third-parties",
    {
      method: "GET",
      fallbackError: "Gagal memuat daftar third party.",
    }
  );
  if (res.success && !Array.isArray(res.data)) {
    return { success: true, data: [] };
  }
  return res;
}

export async function createThirdPartyAction(
  input: ThirdPartyInput
): Promise<ThirdPartyActionResult<ThirdPartyOut>> {
  const payload = normalizeThirdPartyInput(input);
  if (!payload.name) {
    return { success: false, error: "Nama partner wajib diisi." };
  }

  const res = await requestThirdPartyApi<ThirdPartyOut>(
    "/admin/third-parties",
    {
      method: "POST",
      body: payload,
      fallbackError: "Gagal menambahkan third party.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/third-parties");
  }
  return res;
}

export async function updateThirdPartyAction(
  id: string,
  input: ThirdPartyInput
): Promise<ThirdPartyActionResult<ThirdPartyOut>> {
  const payload = normalizeThirdPartyInput(input);
  if (!id || !payload.name) {
    return { success: false, error: "ID dan nama partner wajib diisi." };
  }

  const res = await requestThirdPartyApi<ThirdPartyOut>(
    `/admin/third-parties/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: payload,
      fallbackError: "Gagal memperbarui third party.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/third-parties");
  }
  return res;
}

export async function deleteThirdPartyAction(
  id: string
): Promise<ThirdPartyActionResult> {
  if (!id) {
    return { success: false, error: "ID third party tidak valid." };
  }

  const res = await requestThirdPartyApi(
    `/admin/third-parties/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      fallbackError: "Gagal menghapus third party.",
    }
  );
  if (res.success) {
    revalidatePath("/admin/third-parties");
  }
  return res;
}
