import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_REFRESH_COOKIE_NAME,
  computeMaxAgeFromIso,
  isJwtNotExpired,
  refreshAccessTokenWithBackend,
  verifyAccessTokenWithBackend,
} from "@/lib/auth-token";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/admin")) {
    const accessToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const refreshToken = request.cookies.get(ADMIN_REFRESH_COOKIE_NAME)?.value;

    const isPrefetch =
      request.headers.get("next-router-prefetch") === "1" ||
      request.headers.get("purpose") === "prefetch";
    const isServerAction = Boolean(request.headers.get("next-action"));

    let isAuthenticated = false;
    let refreshedAccessToken: string | null = null;
    let refreshedExpiresAt: string | undefined;
    let rotatedRefreshToken: string | null = null;

    if (accessToken && isJwtNotExpired(accessToken)) {
      if (isPrefetch || isServerAction || pathname === "/admin/login") {
        isAuthenticated = true;
      } else {
        // Verifikasi 1x ke backend saat navigasi halaman menu admin
        const verified = await verifyAccessTokenWithBackend(accessToken);
        isAuthenticated = Boolean(verified);
      }
    }

    if (!isAuthenticated && refreshToken) {
      const refreshed = await refreshAccessTokenWithBackend(refreshToken);
      if (refreshed) {
        const verified = await verifyAccessTokenWithBackend(
          refreshed.accessToken
        );
        if (verified) {
          isAuthenticated = true;
          refreshedAccessToken = refreshed.accessToken;
          refreshedExpiresAt = refreshed.expiresAt;
          rotatedRefreshToken = refreshed.rotatedRefreshToken;
        }
      }
    }

    const applyRefreshedCookies = (response: NextResponse) => {
      if (refreshedAccessToken) {
        response.cookies.set(ADMIN_COOKIE_NAME, refreshedAccessToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: computeMaxAgeFromIso(refreshedExpiresAt),
        });
      }
      if (rotatedRefreshToken) {
        response.cookies.set(ADMIN_REFRESH_COOKIE_NAME, rotatedRefreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        });
      }
      return response;
    };

    // Jika sudah login dan membuka halaman /admin/login, arahkan ke dashboard /admin
    if (pathname === "/admin/login") {
      if (isAuthenticated) {
        return applyRefreshedCookies(
          NextResponse.redirect(new URL("/admin", request.url))
        );
      }
      return NextResponse.next();
    }

    // Jika belum login pada rute /admin lainnya, redirect ke /admin/login
    if (!isAuthenticated) {
      const loginUrl = new URL("/admin/login", request.url);
      loginUrl.searchParams.set("from", pathname);
      const response = NextResponse.redirect(loginUrl);
      response.cookies.delete(ADMIN_COOKIE_NAME);
      return response;
    }

    return applyRefreshedCookies(NextResponse.next());
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
