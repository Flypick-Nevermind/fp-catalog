import { describe, expect, it } from "vitest";
import {
  normalizeWhatsAppTarget,
  resolveWhatsAppStateBadge,
  validateWhatsAppSendInput,
} from "@/lib/whatsapp-utils";

describe("whatsapp-utils", () => {
  it("normalizes phone numbers while preserving full JIDs", () => {
    expect(normalizeWhatsAppTarget(" 0877-8766-6008 ")).toBe("087787666008");
    expect(normalizeWhatsAppTarget("+62 812-3456-7890")).toBe("6281234567890");
    expect(normalizeWhatsAppTarget("6287787666008@s.whatsapp.net")).toBe(
      "6287787666008@s.whatsapp.net"
    );
    expect(normalizeWhatsAppTarget("120363012345678@g.us")).toBe(
      "120363012345678@g.us"
    );
  });

  it("validates recipient numbers, JIDs, and message content", () => {
    expect(validateWhatsAppSendInput("0877-8766-6008", " Halo kak ")).toEqual({
      ok: true,
      to: "087787666008",
      message: "Halo kak",
    });

    expect(
      validateWhatsAppSendInput("120363012345@g.us", "Update PO")
    ).toEqual({
      ok: true,
      to: "120363012345@g.us",
      message: "Update PO",
    });

    expect(validateWhatsAppSendInput("", "Halo").ok).toBe(false);
    expect(validateWhatsAppSendInput("1234", "Halo").ok).toBe(false);
    expect(validateWhatsAppSendInput("user@gmail.com", "Halo").ok).toBe(false);
    expect(validateWhatsAppSendInput("087787666008", "   ").ok).toBe(false);
  });

  it("maps WhatsApp connection states into clear UI badges", () => {
    expect(
      resolveWhatsAppStateBadge({
        connected: true,
        logged_in: true,
        state: "connected",
      })
    ).toEqual({
      tone: "success",
      label: "Terhubung & Siap Kirim",
    });

    expect(
      resolveWhatsAppStateBadge({
        connected: false,
        logged_in: true,
        state: "connecting",
      })
    ).toEqual({
      tone: "warning",
      label: "Sudah Login · Menghubungkan Ulang",
    });

    expect(
      resolveWhatsAppStateBadge({
        connected: false,
        logged_in: false,
        state: "qr",
      })
    ).toEqual({
      tone: "danger",
      label: "Belum Login (Scan QR)",
    });

    expect(resolveWhatsAppStateBadge(null).tone).toBe("danger");
  });
});
