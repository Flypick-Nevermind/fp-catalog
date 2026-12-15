import { TncItem, TncType, TncTypePublic } from "@/types/database";

export interface TncTypeInput {
  code: string;
  name: string;
  description?: string;
  sort_order?: number;
}

export interface TncItemInput {
  title: string;
  body?: string;
  sort_order?: number;
  enabled?: boolean;
}

/**
 * Menormalisasi input kode slug TnC (huruf kecil, spasi menjadi strip).
 */
export function normalizeTncCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "");
}

/**
 * Validasi input create/update tipe TnC.
 */
export function validateTncTypeInput(input: TncTypeInput): string | null {
  const code = normalizeTncCode(input.code || "");
  const name = (input.name || "").trim();
  if (!code) return "Kode tipe TnC wajib diisi.";
  if (!name) return "Nama tipe TnC wajib diisi.";
  if (
    input.sort_order !== undefined &&
    (!Number.isFinite(input.sort_order) || input.sort_order < 0)
  ) {
    return "Urutan (sort order) tidak boleh negatif.";
  }
  return null;
}

/**
 * Validasi input pembuatan item TnC.
 */
export function validateTncItemCreateInput(input: TncItemInput): string | null {
  if (!(input.title || "").trim()) return "Judul item TnC wajib diisi.";
  if (
    input.sort_order !== undefined &&
    (!Number.isFinite(input.sort_order) || input.sort_order < 0)
  ) {
    return "Urutan (sort order) tidak boleh negatif.";
  }
  return null;
}

/**
 * Validasi input update parsial item TnC.
 */
export function validateTncItemUpdateInput(
  input: Partial<TncItemInput>
): string | null {
  if (input.title !== undefined && !input.title.trim()) {
    return "Judul item TnC tidak boleh kosong.";
  }
  if (
    input.sort_order !== undefined &&
    (!Number.isFinite(input.sort_order) || input.sort_order < 0)
  ) {
    return "Urutan (sort order) tidak boleh negatif.";
  }
  return null;
}

function normalizeTncItem(raw: Record<string, unknown>): TncItem {
  return {
    id: String(raw.id ?? ""),
    type_id: raw.type_id ? String(raw.type_id) : undefined,
    title: String(raw.title ?? ""),
    body: String(raw.body ?? ""),
    sort_order: Number(raw.sort_order ?? 0) || 0,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : true,
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

function normalizeTncTypeRecord(raw: Record<string, unknown>): TncType {
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items = rawItems
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object")
    )
    .map(normalizeTncItem)
    .sort((a, b) => a.sort_order - b.sort_order);

  return {
    id: String(raw.id ?? ""),
    code: String(raw.code ?? ""),
    name: String(raw.name ?? ""),
    description:
      raw.description !== undefined && raw.description !== null
        ? String(raw.description)
        : null,
    sort_order: Number(raw.sort_order ?? 0) || 0,
    items,
    created_at: raw.created_at ? String(raw.created_at) : undefined,
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

/**
 * Menormalisasi & mengurutkan daftar tipe TnC beserta item di dalamnya berdasarkan `sort_order`.
 */
export function normalizeAdminTncTypes(payload: unknown): TncType[] {
  const list = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === "object" &&
        Array.isArray((payload as { items?: unknown }).items)
      ? ((payload as { items: unknown[] }).items)
      : [];

  return list
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
    .map(normalizeTncTypeRecord)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/**
 * Menormalisasi response detail tipe TnC (`GET /admin/tnc/types/{id}`) beserta semua item (termasuk disabled).
 */
export function normalizeAdminTncTypeDetail(
  payload: unknown,
  fallbackId?: string
): TncType | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const obj = payload as Record<string, unknown>;
  const typeObj =
    obj.type && typeof obj.type === "object" && !Array.isArray(obj.type)
      ? { ...(obj.type as Record<string, unknown>), items: obj.items ?? (obj.type as Record<string, unknown>).items }
      : obj;

  const normalized = normalizeTncTypeRecord(typeObj);
  if (!normalized.id && fallbackId) {
    normalized.id = fallbackId;
  }
  return normalized.id ? normalized : null;
}

/**
 * Menormalisasi & mengurutkan daftar TnC publik berdasarkan `sort_order`.
 */
export function normalizePublicTncTypes(payload: unknown): TncTypePublic[] {
  if (!Array.isArray(payload)) return [];

  return payload
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
    .map((raw) => {
      const rawItems = Array.isArray(raw.items) ? raw.items : [];
      const items = rawItems
        .filter((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === "object")
        )
        .filter((item) => item.enabled !== false)
        .map((item) => ({
          title: String(item.title ?? ""),
          body: String(item.body ?? ""),
          sort_order: Number(item.sort_order ?? 0) || 0,
        }))
        .sort((a, b) => a.sort_order - b.sort_order);

      return {
        code: String(raw.code ?? ""),
        name: String(raw.name ?? ""),
        description:
          raw.description !== undefined && raw.description !== null
            ? String(raw.description)
            : null,
        sort_order: Number(raw.sort_order ?? 0) || 0,
        items,
      };
    })
    .filter((t) => t.items.length > 0)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}
