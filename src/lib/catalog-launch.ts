export const DEFAULT_CATALOG_LAUNCH_AT = "2026-12-15T00:00:00+07:00";

const DISABLED_TOKENS = new Set([
  "",
  "off",
  "false",
  "disabled",
  "disable",
  "0",
  "none",
]);

export interface CatalogLaunchConfig {
  enabled: boolean;
  launchAtIso: string | null;
  launchAtMs: number | null;
}

export interface LaunchCountdownParts {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isLaunched: boolean;
}

/**
 * Mengurai konfigurasi waktu launching katalog dari env `NEXT_PUBLIC_CATALOG_LAUNCH_AT`.
 * - Jika tidak di-set (`undefined`/`null`), memakai default `DEFAULT_CATALOG_LAUNCH_AT` (15 Des 2026 00:00 WIB).
 * - Jika diisi `"off"`, `"false"`, `"disabled"`, `"0"`, `"none"`, atau string kosong `""`, mode Coming Soon dimatikan.
 */
export function resolveCatalogLaunchConfig(
  rawValue?: string | null
): CatalogLaunchConfig {
  if (rawValue !== undefined && rawValue !== null) {
    const trimmed = rawValue.trim();
    if (DISABLED_TOKENS.has(trimmed.toLowerCase())) {
      return { enabled: false, launchAtIso: null, launchAtMs: null };
    }
    const ms = Date.parse(trimmed);
    if (!Number.isFinite(ms)) {
      return { enabled: false, launchAtIso: null, launchAtMs: null };
    }
    return { enabled: true, launchAtIso: trimmed, launchAtMs: ms };
  }

  const defaultMs = Date.parse(DEFAULT_CATALOG_LAUNCH_AT);
  if (!Number.isFinite(defaultMs)) {
    return { enabled: false, launchAtIso: null, launchAtMs: null };
  }
  return {
    enabled: true,
    launchAtIso: DEFAULT_CATALOG_LAUNCH_AT,
    launchAtMs: defaultMs,
  };
}

/**
 * Mengambil nilai env `NEXT_PUBLIC_CATALOG_LAUNCH_AT`.
 */
export function getCatalogLaunchEnv(): string | undefined {
  return process.env.NEXT_PUBLIC_CATALOG_LAUNCH_AT;
}

/**
 * Menentukan apakah halaman `/catalog` masih dalam fase pre-launch (Coming Soon).
 */
export function isCatalogPreLaunch(
  nowMs: number = Date.now(),
  rawValue: string | null | undefined = getCatalogLaunchEnv()
): boolean {
  const cfg = resolveCatalogLaunchConfig(rawValue);
  if (!cfg.enabled || cfg.launchAtMs === null) {
    return false;
  }
  return nowMs < cfg.launchAtMs;
}

/**
 * Menghitung sisa waktu menuju target launching.
 */
export function getLaunchCountdownParts(
  launchAtMs: number,
  nowMs: number
): LaunchCountdownParts {
  const diff = Math.max(0, launchAtMs - nowMs);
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
    isLaunched: diff <= 0,
  };
}

/**
 * Memformat tanggal launching ke format lokal Indonesia (WIB).
 */
export function formatLaunchDateWIB(launchAtMs: number): {
  dateLabel: string;
  timeLabel: string;
} {
  const dateObj = new Date(launchAtMs);
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dateObj);

  const rawTime = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(dateObj);

  return {
    dateLabel,
    timeLabel: `${rawTime.replace(".", ":")} WIB`,
  };
}
