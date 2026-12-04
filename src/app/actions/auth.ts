"use server";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME,
  AdminUser,
  LoginResponseData,
  computeMaxAgeFromIso,
  extractCookieValue,
  isJwtNotExpired,
  refreshAccessTokenWithBackend,
  verifyAccessTokenWithBackend,
} from "@/lib/auth-token";

export interface AuthActionResult {
  success: boolean;
  error?: string;
}

export interface AdminSession {
  accessToken: string;
  user: AdminUser;
}

function getCookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    ...(typeof maxAge === "number" ? { maxAge } : {}),
  };
}

export async function loginAdminAction(
  email: string,
  password: string
): Promise<AuthActionResult> {
  const trimmedEmail = email.trim();
  if (!trimmedEmail || !password) {
    return {
      success: false,
      error: "Email dan password wajib diisi.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: trimmedEmail,
        password,
      }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<LoginResponseData>(res);
    if (!parsed.ok || !parsed.data?.access_token) {
      return {
        success: false,
        error: parsed.errorMessage || "Email atau password salah.",
      };
    }

    const cookieStore = cookies();
    const maxAge = computeMaxAgeFromIso(parsed.data.expires_at);
    cookieStore.set(
      ADMIN_COOKIE_NAME,
      parsed.data.access_token,
      getCookieOptions(maxAge)
    );

    const refreshToken = extractCookieValue(
      res.headers.get("set-cookie"),
      ADMIN_REFRESH_COOKIE_NAME
    );
    if (refreshToken) {
      cookieStore.set(
        ADMIN_REFRESH_COOKIE_NAME,
        refreshToken,
        getCookieOptions(60 * 60 * 24 * 30)
      );
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server autentikasi. Silakan coba lagi.",
    };
  }
}

export async function logoutAdminAction() {
  const cookieStore = cookies();
  const refreshToken = cookieStore.get(ADMIN_REFRESH_COOKIE_NAME)?.value;

  try {
    await fetch(`${getApiBaseUrl()}/admin/auth/logout`, {
      method: "POST",
      headers: refreshToken
        ? { Cookie: `${ADMIN_REFRESH_COOKIE_NAME}=${refreshToken}` }
        : undefined,
      cache: "no-store",
    });
  } catch {
    // Tetap hapus cookie lokal meskipun request logout ke backend gagal
  }

  cookieStore.delete(ADMIN_COOKIE_NAME);
  cookieStore.delete(ADMIN_REFRESH_COOKIE_NAME);
  redirect("/admin/login");
}

const resolveAdminSession = cache(async (): Promise<AdminSession | null> => {
  const cookieStore = cookies();
  const accessToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  if (accessToken && isJwtNotExpired(accessToken)) {
    const verified = await verifyAccessTokenWithBackend(accessToken);
    if (verified) {
      return {
        accessToken,
        user: {
          email: verified.email,
          role: verified.role,
          display_name: verified.display_name,
        },
      };
    }
  }

  const refreshToken = cookieStore.get(ADMIN_REFRESH_COOKIE_NAME)?.value;
  if (!refreshToken) {
    return null;
  }

  const refreshed = await refreshAccessTokenWithBackend(refreshToken);
  if (!refreshed) {
    return null;
  }

  const user = await verifyAccessTokenWithBackend(refreshed.accessToken);
  if (!user) {
    return null;
  }

  try {
    const maxAge = computeMaxAgeFromIso(refreshed.expiresAt);
    cookieStore.set(
      ADMIN_COOKIE_NAME,
      refreshed.accessToken,
      getCookieOptions(maxAge)
    );
    if (refreshed.rotatedRefreshToken) {
      cookieStore.set(
        ADMIN_REFRESH_COOKIE_NAME,
        refreshed.rotatedRefreshToken,
        getCookieOptions(60 * 60 * 24 * 30)
      );
    }
  } catch {
    // cookies().set() tidak tersedia saat dipanggil dari Server Component render
  }

  return {
    accessToken: refreshed.accessToken,
    user: {
      email: user.email,
      role: user.role,
      display_name: user.display_name,
    },
  };
});

export async function getAdminSession(): Promise<AdminSession | null> {
  return resolveAdminSession();
}

export async function verifyAdminSession(): Promise<boolean> {
  const session = await getAdminSession();
  return Boolean(session);
}

export async function changePasswordAction(
  currentPassword: string,
  newPassword: string
): Promise<AuthActionResult> {
  if (!currentPassword || !newPassword) {
    return {
      success: false,
      error: "Password saat ini dan password baru wajib diisi.",
    };
  }

  const session = await getAdminSession();
  if (!session) {
    return {
      success: false,
      error: "Sesi login telah berakhir. Silakan login kembali.",
    };
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/auth/change-password`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
      cache: "no-store",
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        success: false,
        error: parsed.errorMessage || "Gagal mengubah password.",
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      error: "Gagal terhubung ke server. Silakan coba lagi.",
    };
  }
}
