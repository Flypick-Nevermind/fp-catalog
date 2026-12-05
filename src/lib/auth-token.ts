import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME,
} from "@/constants/cookies";

export { ADMIN_COOKIE_NAME, ADMIN_REFRESH_COOKIE_NAME };

export interface AdminUser {
  email: string;
  role: string;
  display_name: string;
}

export interface LoginResponseData {
  access_token: string;
  expires_at: string;
  user: AdminUser;
}

export interface TokenResponseData {
  access_token: string;
  expires_at: string;
}

export interface VerifyResponseData {
  valid: boolean;
  email: string;
  role: string;
  display_name: string;
}

/**
 * Memverifikasi access token JWT ke backend `/admin/auth/verify`.
 */
export async function verifyAccessTokenWithBackend(
  accessToken: string
): Promise<VerifyResponseData | null> {
  if (!accessToken) return null;

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/auth/verify`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<VerifyResponseData>(res);
    if (!parsed.ok || !parsed.data?.valid) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

/**
 * Memperbarui access token menggunakan cookie refresh `fp_aio_refresh`.
 */
export async function refreshAccessTokenWithBackend(
  refreshToken: string
): Promise<{
  accessToken: string;
  expiresAt?: string;
  rotatedRefreshToken: string | null;
} | null> {
  if (!refreshToken) return null;

  try {
    const res = await fetch(`${getApiBaseUrl()}/admin/auth/refresh`, {
      method: "POST",
      headers: {
        Cookie: `${ADMIN_REFRESH_COOKIE_NAME}=${refreshToken}`,
      },
      cache: "no-store",
    });

    const parsed = await parseApiResponse<TokenResponseData>(res);
    if (!parsed.ok || !parsed.data?.access_token) {
      return null;
    }

    const rotatedRefreshToken = extractCookieValue(
      res.headers.get("set-cookie"),
      ADMIN_REFRESH_COOKIE_NAME
    );

    return {
      accessToken: parsed.data.access_token,
      expiresAt: parsed.data.expires_at,
      rotatedRefreshToken,
    };
  } catch {
    return null;
  }
}

/**
 * Mengambil nilai cookie tertentu dari header `Set-Cookie`.
 */
export function extractCookieValue(
  setCookieHeader: string | null,
  cookieName: string
): string | null {
  if (!setCookieHeader) return null;
  const escaped = cookieName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = setCookieHeader.match(new RegExp(`(?:^|,\\s*)${escaped}=([^;]+)`));
  return match ? match[1] : null;
}

/**
 * Menghitung `maxAge` (detik) dari timestamp ISO `expires_at`.
 */
export function computeMaxAgeFromIso(
  expiresAt?: string,
  fallbackSeconds = 60 * 60 * 24
): number {
  if (!expiresAt) return fallbackSeconds;
  const diffSeconds = Math.floor((Date.parse(expiresAt) - Date.now()) / 1000);
  return Number.isFinite(diffSeconds) && diffSeconds > 0
    ? diffSeconds
    : fallbackSeconds;
}

/**
 * Mengecek apakah payload JWT memiliki `exp` yang masih berlaku (tanpa network call).
 * Verifikasi signature tetap dilakukan oleh backend pada request API.
 */
export function isJwtNotExpired(token: string, skewSeconds = 30): boolean {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp > Math.floor(Date.now() / 1000) + skewSeconds;
}

interface JwtPayload {
  exp?: number;
  email?: string;
  role?: string;
  display?: string;
  display_name?: string;
}

function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch {
    return null;
  }
}

/**
 * Mengambil informasi user (`email`, `role`, `display_name`) langsung dari payload JWT.
 */
export function decodeJwtUser(token: string): AdminUser | null {
  const payload = decodeJwtPayload(token);
  if (!payload || !payload.email || !payload.role) return null;
  return {
    email: payload.email,
    role: payload.role,
    display_name: payload.display_name || payload.display || payload.email,
  };
}
