const DEFAULT_API_BASE_URL =
  "https://fp-catalog-service-production.up.railway.app";

export interface ApiErrorBody {
  code?: number;
  message?: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: ApiErrorBody;
}

export interface ParsedApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
}

/**
 * Mengembalikan base URL backend Go tanpa trailing slash.
 */
export function getApiBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    process.env.API_BASE_URL ||
    DEFAULT_API_BASE_URL;
  return raw.trim().replace(/\/+$/, "");
}

/**
 * Mem-parsing response JSON standar dari FP AIO Service API (`{ success, data, error }`).
 */
export async function parseApiResponse<T>(
  res: Response
): Promise<ParsedApiResult<T>> {
  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    payload = null;
  }

  if (res.ok && payload?.success) {
    return {
      ok: true,
      status: res.status,
      data: (payload.data ?? null) as T | null,
      errorMessage: null,
    };
  }

  const errorMessage =
    payload?.error?.message ||
    `Permintaan ke server gagal (HTTP ${res.status}).`;

  return {
    ok: false,
    status: res.status,
    data: null,
    errorMessage,
  };
}

