import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { ensureVisitorIdCookie } from "@/lib/visitor-id";
import type {
  AdEventType,
  PublicAdDetail,
  PublicAdSlot,
} from "@/types/database";

/**
 * Mengambil 3 slot banner publik via same-origin proxy `/api/public/ads`
 * agar first-party cookie `fp_visitor` ikut terkirim otomatis.
 */
export async function fetchPublicAdSlots(): Promise<PublicAdSlot[]> {
  ensureVisitorIdCookie();

  try {
    const res = await fetch("/api/public/ads", {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) return [null, null, null];

    const json = (await res.json()) as { slots?: PublicAdSlot[] };
    const raw = Array.isArray(json.slots) ? json.slots : [null, null, null];
    return [raw[0] ?? null, raw[1] ?? null, raw[2] ?? null];
  } catch {
    return [null, null, null];
  }
}

/**
 * Mengirim event tracking (`impression` | `click` | `share`) secara silent.
 * Menggunakan `keepalive: true` agar request tetap terkirim saat navigasi halaman.
 */
export async function trackAdEvent(
  adId: string,
  event: AdEventType
): Promise<void> {
  if (!adId) return;
  ensureVisitorIdCookie();

  try {
    await fetch(`/api/public/ads/${encodeURIComponent(adId)}/track`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event }),
      keepalive: true,
    });
  } catch {
    // PRD §7: swallow silent, jangan tampilkan error ke visitor
  }
}

/**
 * Mengambil detail iklan publik dari backend (`GET /public/ads/{id}`).
 * Mengembalikan null jika 404 (expired / draft / tidak ditemukan).
 */
export async function fetchPublicAdDetail(
  id: string
): Promise<PublicAdDetail | null> {
  if (!id) return null;

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/ads/${encodeURIComponent(id)}`,
      {
        method: "GET",
        cache: "no-store",
      }
    );

    if (res.status === 404) return null;

    const parsed = await parseApiResponse<PublicAdDetail>(res);
    if (!parsed.ok || !parsed.data) return null;

    return parsed.data;
  } catch {
    return null;
  }
}
