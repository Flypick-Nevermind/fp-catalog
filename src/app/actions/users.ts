"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { getAdminSession } from "@/app/actions/auth";

export type AdminRole = "superadmin" | "admin";

export interface AdminUserItem {
  id: string;
  display_name: string;
  email: string;
  role: AdminRole | string;
  is_active: boolean;
  last_login_at?: string | null;
}

export interface CreateAdminInput {
  display_name: string;
  email: string;
  password: string;
  role: AdminRole;
}

export interface UpdateAdminInput {
  display_name?: string;
  email?: string;
  role?: AdminRole;
  is_active?: boolean;
}

export interface UserActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function listAdminUsersAction(): Promise<
  UserActionResult<AdminUserItem[]>
> {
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
      error: "Hanya superadmin yang dapat mengakses daftar akun admin.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/users`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<AdminUserItem[]>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memuat daftar akun admin.",
      };
    }

    return {
      success: true,
      data: Array.isArray(parsed.data) ? parsed.data : [],
    };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server.",
    };
  }
}

export async function createAdminUserAction(
  input: CreateAdminInput
): Promise<UserActionResult> {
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
      error: "Hanya superadmin yang dapat membuat akun admin.",
    };
  }

  const displayName = input.display_name.trim();
  const email = input.email.trim();
  if (!displayName || !email || !input.password) {
    return {
      success: false,
      error: "Nama tampilan, email, dan password wajib diisi.",
    };
  }

  if (input.password.length < 8) {
    return {
      success: false,
      error: "Password minimal 8 karakter.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        display_name: displayName,
        email,
        password: input.password,
        role: input.role,
      }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal membuat akun admin.",
      };
    }

    revalidatePath("/admin/users");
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

export async function updateAdminUserAction(
  id: string,
  input: UpdateAdminInput
): Promise<UserActionResult> {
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
      error: "Hanya superadmin yang dapat memperbarui akun admin.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return {
      success: false,
      error: "ID akun admin tidak valid.",
    };
  }

  const body: UpdateAdminInput = {};
  if (typeof input.display_name === "string") {
    const trimmedName = input.display_name.trim();
    if (!trimmedName) {
      return {
        success: false,
        error: "Nama tampilan wajib diisi.",
      };
    }
    body.display_name = trimmedName;
  }
  if (typeof input.email === "string") {
    const trimmedEmail = input.email.trim();
    if (!trimmedEmail) {
      return {
        success: false,
        error: "Email wajib diisi.",
      };
    }
    body.email = trimmedEmail;
  }
  if (input.role) {
    body.role = input.role;
  }
  if (typeof input.is_active === "boolean") {
    body.is_active = input.is_active;
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/users/${encodeURIComponent(trimmedId)}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify(body),
        cache: "no-store",
      }
    );

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal memperbarui akun admin.",
      };
    }

    revalidatePath("/admin/users");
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

export async function deleteAdminUserAction(
  id: string
): Promise<UserActionResult> {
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
      error: "Hanya superadmin yang dapat menghapus akun admin.",
    };
  }

  const trimmedId = id?.trim();
  if (!trimmedId) {
    return {
      success: false,
      error: "ID akun admin tidak valid.",
    };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/admin/users/${encodeURIComponent(trimmedId)}`,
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
        error: parsed.errorMessage || "Gagal menghapus akun admin.",
      };
    }

    revalidatePath("/admin/users");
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
