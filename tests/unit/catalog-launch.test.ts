import { describe, expect, it } from "vitest";
import {
  DEFAULT_CATALOG_LAUNCH_AT,
  formatLaunchDateWIB,
  getLaunchCountdownParts,
  isCatalogPreLaunch,
  resolveCatalogLaunchConfig,
} from "@/lib/catalog-launch";

describe("catalog-launch", () => {
  it("memakai default Selasa 15 Desember 2026 00:00 WIB saat env belum diset", () => {
    const cfg = resolveCatalogLaunchConfig(undefined);
    expect(cfg.enabled).toBe(true);
    expect(cfg.launchAtIso).toBe(DEFAULT_CATALOG_LAUNCH_AT);
    expect(cfg.launchAtMs).toBe(Date.parse("2026-12-15T00:00:00+07:00"));
  });

  it("mematikan Coming Soon saat env bernilai off/false/kosong/invalid", () => {
    for (const val of ["off", "OFF", "false", "disabled", "0", "", "invalid"]) {
      const cfg = resolveCatalogLaunchConfig(val);
      expect(cfg.enabled).toBe(false);
      expect(cfg.launchAtMs).toBeNull();
    }
  });

  it("menentukan status pre-launch otomatis sebelum dan sesudah waktu target", () => {
    const targetIso = "2026-12-15T00:00:00+07:00";
    const beforeMs = Date.parse("2026-12-12T23:30:00+07:00");
    const exactMs = Date.parse(targetIso);
    const afterMs = Date.parse("2026-12-15T00:00:01+07:00");

    expect(isCatalogPreLaunch(beforeMs, targetIso)).toBe(true);
    expect(isCatalogPreLaunch(exactMs, targetIso)).toBe(false);
    expect(isCatalogPreLaunch(afterMs, targetIso)).toBe(false);
    expect(isCatalogPreLaunch(beforeMs, "off")).toBe(false);
  });

  it("menghitung countdown hari, jam, menit, detik dengan tepat", () => {
    const targetMs = Date.parse("2026-12-15T00:00:00+07:00");
    const nowMs = Date.parse("2026-12-12T22:58:55+07:00");
    const parts = getLaunchCountdownParts(targetMs, nowMs);

    expect(parts).toEqual({
      totalMs: targetMs - nowMs,
      days: 2,
      hours: 1,
      minutes: 1,
      seconds: 5,
      isLaunched: false,
    });

    expect(getLaunchCountdownParts(targetMs, targetMs + 5000).isLaunched).toBe(
      true
    );
  });

  it("memformat tanggal launching ke Bahasa Indonesia zona WIB", () => {
    const targetMs = Date.parse("2026-12-15T00:00:00+07:00");
    const formatted = formatLaunchDateWIB(targetMs);
    expect(formatted.dateLabel).toBe("Selasa, 15 Desember 2026");
    expect(formatted.timeLabel).toBe("00:00 WIB");
  });
});
