"use server";

import { revalidatePath } from "next/cache";
import { getAdminSession } from "@/app/actions/auth";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import type { Ad, AdStatsDetail, AdStatus } from "@/types/database";

export interface AdsActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface SaveAdPayload {
  name: string;
  image_url: string;
  content?: string;
  status?: AdStatus;
  active_from: string;
  active_until: string;
  daily_budget: number;
}

export async function listAdminAdsAction(
  status?: AdStatus | "all"
): Promise<AdsActionResult<Ad[]>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const query =
      status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    const res = await fetch(`${getApiBaseUrl()}/admin/ads${query}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<Ad[] | { items?: Ad[] }>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar iklan.",
      };
    }

    const items = Array.isArray(parsed.data)
      ? parsed.data
      : Array.isArray(parsed.data?.items)
      ? parsed.data.items
      : [];

    return { success: true, data: items };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function getAdminAdDetailAction(
  id: string
): Promise<AdsActionResult<Ad>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID iklan tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/ads/${encodeURIComponent(trimmedId)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<Ad>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat detail iklan.",
      };
    }

    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createAdminAdAction(
  payload: SaveAdPayload
): Promise<AdsActionResult<Ad>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/ads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<Ad>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat iklan.",
      };
    }

    revalidatePath("/admin/ads");
    revalidatePath("/catalog");
    return { success: true, data: parsed.data ?? undefined };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function updateAdminAdAction(
  id: string,
  payload: Partial<SaveAdPayload>
): Promise<AdsActionResult<void>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID iklan tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/ads/${encodeURIComponent(trimmedId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(payload),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui iklan.",
      };
    }

    revalidatePath("/admin/ads");
    revalidatePath(`/admin/ads/${trimmedId}`);
    revalidatePath(`/ads/${trimmedId}`);
    revalidatePath("/catalog");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function deleteAdminAdAction(
  id: string
): Promise<AdsActionResult<void>> {
  const session = await getAdminSession();
  if (!session) {
    return { success: false, error: "Akses ditolak." };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID iklan tidak valid." };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/ads/${encodeURIComponent(trimmedId)}`,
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
        error: parsed.errorMessage || "Gagal menghapus iklan.",
      };
    }

    revalidatePath("/admin/ads");
    revalidatePath(`/admin/ads/${trimmedId}`);
    revalidatePath(`/ads/${trimmedId}`);
    revalidatePath("/catalog");
    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function getAdminAdStatsAction(
  id: string,
  days = 31
): Promise<AdsActionResult<AdStatsDetail>> {
  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return { success: false, error: "ID iklan tidak valid." };
  }

  const safeDays = Math.max(1, Math.min(365, Math.trunc(Number(days) || 31)));

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/ads/${encodeURIComponent(
        trimmedId
      )}/stats?days=${safeDays}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<AdStatsDetail>(res);
    if (!parsed.ok || !parsed.data) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat statistik iklan.",
      };
    }

    return { success: true, data: parsed.data };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}
