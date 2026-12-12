import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { normalizePublicTncTypes } from "@/lib/tnc-utils";
import { TncTypePublic } from "@/types/database";

export async function fetchPublicTnc(): Promise<{
  types: TncTypePublic[];
  error: string | null;
}> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/public/tnc`, {
      method: "GET",
      next: { revalidate: 60, tags: ["public-tnc"] },
    });

    const parsed = await parseApiResponse<unknown>(res);
    if (!parsed.ok) {
      return {
        types: [],
        error: parsed.errorMessage || "Gagal memuat Syarat & Ketentuan.",
      };
    }

    return {
      types: normalizePublicTncTypes(parsed.data),
      error: null,
    };
  } catch {
    return {
      types: [],
      error: "Gagal terhubung ke server.",
    };
  }
}
