export interface WhatsAppStatusInfo {
  connected: boolean;
  logged_in: boolean;
  state: string;
}

export interface WhatsAppQrInfo {
  jid?: string | null;
  last_error?: string | null;
  logged_in: boolean;
  qr?: string | null;
  qr_code?: string | null;
  state: string;
}

export interface WhatsAppSendResult {
  message_id?: string;
}

export interface WhatsAppStateBadge {
  tone: "success" | "warning" | "danger";
  label: string;
}

/**
 * Menormalkan target nomor/JID WhatsApp sambil mempertahankan JID penuh (@s.whatsapp.net / @g.us / @lid).
 */
export function normalizeWhatsAppTarget(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed;
  return trimmed.replace(/[\s\-().+]/g, "");
}

/**
 * Memvalidasi nomor tujuan dan isi pesan WhatsApp sebelum dikirim ke backend.
 */
export function validateWhatsAppSendInput(
  rawTo: string,
  rawMessage: string
): { ok: true; to: string; message: string } | { ok: false; error: string } {
  const normalizedTo = normalizeWhatsAppTarget(rawTo);
  const message = rawMessage.trim();

  if (!normalizedTo) {
    return { ok: false, error: "Nomor tujuan atau JID WhatsApp wajib diisi." };
  }

  if (normalizedTo.includes("@")) {
    const validJid = /^[^\s@]+@(s\.whatsapp\.net|g\.us|lid)$/i.test(normalizedTo);
    if (!validJid) {
      return {
        ok: false,
        error: "Format JID tidak valid (harus berakhiran @s.whatsapp.net, @g.us, atau @lid).",
      };
    }
  } else {
    const digitsOnly = normalizedTo.replace(/\D/g, "");
    if (digitsOnly.length < 8 || digitsOnly.length > 16 || digitsOnly !== normalizedTo) {
      return {
        ok: false,
        error: "Nomor tujuan tidak valid. Gunakan format 08... atau 628... (8–16 digit).",
      };
    }
  }

  if (!message) {
    return { ok: false, error: "Isi pesan WhatsApp tidak boleh kosong." };
  }

  return { ok: true, to: normalizedTo, message };
}

/**
 * Menentukan label dan warna status koneksi WhatsApp Gateway di admin.
 */
export function resolveWhatsAppStateBadge(
  status?: Partial<WhatsAppStatusInfo> | null
): WhatsAppStateBadge {
  if (!status) {
    return { tone: "danger", label: "Status Tidak Diketahui" };
  }
  if (status.logged_in && status.connected) {
    return { tone: "success", label: "Terhubung & Siap Kirim" };
  }
  if (status.logged_in && !status.connected) {
    return { tone: "warning", label: "Sudah Login · Menghubungkan Ulang" };
  }
  return { tone: "danger", label: "Belum Login (Scan QR)" };
}
