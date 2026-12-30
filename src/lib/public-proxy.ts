import { NextResponse } from "next/server";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";

/**
 * Meneruskan request publik ke backend Go dan membungkus JSON response secara konsisten.
 */
export async function proxyPublicApi<T>(
  upstreamPath: string,
  options: {
    method: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    fallbackError: string;
  }
): Promise<NextResponse> {
  try {
    const headers: Record<string, string> = {
      accept: "application/json",
    };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const res = await fetch(`${getApiBaseUrl()}${upstreamPath}`, {
      method: options.method,
      headers,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<T>(res);
    if (!parsed.ok) {
      return NextResponse.json(
        {
          success: false,
          error: { message: parsed.errorMessage || options.fallbackError },
        },
        { status: parsed.status || 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: parsed.data,
      },
      { status: res.status || 200 }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { message: "Gagal terhubung ke server." },
      },
      { status: 502 }
    );
  }
}
