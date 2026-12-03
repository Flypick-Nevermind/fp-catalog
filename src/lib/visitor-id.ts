const VISITOR_COOKIE_NAME = "fp_visitor";
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 tahun

function generateUuidV4(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Mengambil atau membuat UUID v4 pada first-party cookie `fp_visitor`.
 * Non-HttpOnly & tanpa PII, digunakan untuk stabilitas rotasi iklan per hari dan dedup impression.
 */
export function ensureVisitorIdCookie(): string | null {
  if (typeof document === "undefined") return null;

  const existing = readCookie(VISITOR_COOKIE_NAME);
  if (existing && existing.trim().length > 0) {
    return existing.trim();
  }

  const newId = generateUuidV4();
  const isSecure =
    typeof window !== "undefined" && window.location.protocol === "https:";
  const secureFlag = isSecure ? "; Secure" : "";

  document.cookie = `${VISITOR_COOKIE_NAME}=${encodeURIComponent(
    newId
  )}; Path=/; Max-Age=${VISITOR_COOKIE_MAX_AGE}; SameSite=Lax${secureFlag}`;

  return newId;
}
