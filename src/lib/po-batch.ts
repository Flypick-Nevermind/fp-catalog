export type PoBatchPhase = "open" | "closing_soon" | "closed";

export interface PoBatchOut {
  id: string;
  title: string;
  description?: string | null;
  end_date: string; // RFC3339 / ISO-8601 timestamp
  created_at?: string;
  updated_at?: string;
}

export interface CountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

const CLOSING_SOON_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 jam

/**
 * Memecah sisa waktu menuju target ISO timestamp menjadi hari, jam, menit, detik.
 */
export function getCountdownParts(
  targetIso: string,
  nowMs: number = Date.now()
): CountdownParts {
  const targetMs = Date.parse(targetIso);
  if (Number.isNaN(targetMs)) {
    return {
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isExpired: true,
    };
  }

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return {
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isExpired: true,
    };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    isExpired: false,
  };
}

/**
 * Menentukan fase PO berdasarkan sisa waktu menuju `end_date`:
 * - "closed": sudah lewat tenggat
 * - "closing_soon": sisa <= 24 jam (mode urgensi tinggi)
 * - "open": masih > 24 jam
 */
export function getPoBatchPhase(
  batch: Pick<PoBatchOut, "end_date">,
  nowMs: number = Date.now()
): PoBatchPhase {
  const parts = getCountdownParts(batch.end_date, nowMs);
  if (parts.isExpired) return "closed";
  if (parts.totalMs <= CLOSING_SOON_THRESHOLD_MS) return "closing_soon";
  return "open";
}

/**
 * Format ringkas sisa waktu untuk strip kompak (misal: "2 hari 5 jam" atau "5 jam 14 menit").
 */
export function formatCountdownCompact(parts: CountdownParts): string {
  if (parts.isExpired) return "Sudah tutup";
  if (parts.days > 0) {
    return `${parts.days} hari ${parts.hours} jam`;
  }
  if (parts.hours > 0) {
    return `${parts.hours} jam ${parts.minutes} menit`;
  }
  if (parts.minutes > 0) {
    return `${parts.minutes} menit ${parts.seconds} detik`;
  }
  return `${parts.seconds} detik`;
}

/**
 * Format tanggal tutup PO dalam format Indonesia (WIB), misal: "1 Des 2027".
 */
export function formatBatchEndDateID(endDateIso?: string | null): string | null {
  if (!endDateIso) return null;
  const d = new Date(endDateIso);
  if (Number.isNaN(d.getTime())) return null;

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

/**
 * Mengonversi nilai `<input type="datetime-local">` (WIB) menjadi format
 * RFC3339 eksplisit dengan offset WIB (`YYYY-MM-DDTHH:MM:SS+07:00`) agar
 * tidak pernah salah timezone meskipun server berjalan di UTC.
 */
export function formatDatetimeLocalToBackend(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00+07:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}+07:00`;
  }
  return trimmed;
}

/**
 * Mengonversi timestamp ISO dari backend menjadi nilai `YYYY-MM-DDTHH:MM` (WIB)
 * untuk mengisi `<input type="datetime-local">` saat edit.
 */
export function toWibDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value || "00";
  const hour = get("hour") === "24" ? "00" : get("hour");

  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

// Cache ringan di sisi client agar beberapa instance PoBatchBanner (halaman + drawer)
// tidak menembak endpoint berkali-kali secara bersamaan.
let cachedNextBatch: { value: PoBatchOut | null; fetchedAt: number } | null =
  null;
let inflightNextBatch: Promise<PoBatchOut | null> | null = null;
const CLIENT_CACHE_TTL_MS = 60 * 1000;

export function clearPoBatchClientCache(): void {
  cachedNextBatch = null;
  inflightNextBatch = null;
}

/**
 * Mengambil PO batch terdekat dari proxy publik `/api/public/po-batches/next`.
 */
export async function fetchNextPublicPoBatch(): Promise<PoBatchOut | null> {
  const now = Date.now();
  if (cachedNextBatch && now - cachedNextBatch.fetchedAt < CLIENT_CACHE_TTL_MS) {
    return cachedNextBatch.value;
  }

  if (inflightNextBatch) {
    return inflightNextBatch;
  }

  inflightNextBatch = (async () => {
    try {
      const res = await fetch("/api/public/po-batches/next", {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        success?: boolean;
        data?: PoBatchOut | null;
      };
      const value = json?.success && json.data ? json.data : null;
      cachedNextBatch = { value, fetchedAt: Date.now() };
      return value;
    } catch {
      return null;
    } finally {
      inflightNextBatch = null;
    }
  })();

  return inflightNextBatch;
}
