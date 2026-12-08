import { describe, expect, it } from "vitest";
import {
  formatBatchEndDateID,
  formatCountdownCompact,
  formatDatetimeLocalToBackend,
  getCountdownParts,
  getPoBatchPhase,
  toWibDatetimeLocalValue,
} from "@/lib/po-batch";

describe("po-batch helpers", () => {
  const fixedNow = Date.parse("2026-12-10T05:00:00Z");

  it("computes remaining days, hours, minutes, and seconds accurately", () => {
    const target = new Date(
      fixedNow + (2 * 86400 + 5 * 3600 + 14 * 60 + 9) * 1000
    ).toISOString();

    const parts = getCountdownParts(target, fixedNow);
    expect(parts.isExpired).toBe(false);
    expect(parts.days).toBe(2);
    expect(parts.hours).toBe(5);
    expect(parts.minutes).toBe(14);
    expect(parts.seconds).toBe(9);
  });

  it("marks past or invalid timestamps as expired", () => {
    expect(getCountdownParts("2026-12-09T00:00:00Z", fixedNow).isExpired).toBe(
      true
    );
    expect(getCountdownParts("not-a-date", fixedNow).isExpired).toBe(true);
  });

  it("classifies batch phases into open, closing_soon, and closed", () => {
    const inTwoDays = new Date(fixedNow + 48 * 3600 * 1000).toISOString();
    const inSixHours = new Date(fixedNow + 6 * 3600 * 1000).toISOString();
    const past = new Date(fixedNow - 60 * 1000).toISOString();

    expect(getPoBatchPhase({ end_date: inTwoDays }, fixedNow)).toBe("open");
    expect(getPoBatchPhase({ end_date: inSixHours }, fixedNow)).toBe(
      "closing_soon"
    );
    expect(getPoBatchPhase({ end_date: past }, fixedNow)).toBe("closed");
  });

  it("formats compact countdown labels cleanly", () => {
    expect(
      formatCountdownCompact({
        totalMs: 1,
        days: 2,
        hours: 5,
        minutes: 10,
        seconds: 0,
        isExpired: false,
      })
    ).toBe("2 hari 5 jam");

    expect(
      formatCountdownCompact({
        totalMs: 1,
        days: 0,
        hours: 4,
        minutes: 20,
        seconds: 12,
        isExpired: false,
      })
    ).toBe("4 jam 20 menit");

    expect(
      formatCountdownCompact({
        totalMs: 0,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        isExpired: true,
      })
    ).toBe("Sudah tutup");
  });

  it("formats Indonesian end_date in WIB", () => {
    const formatted = formatBatchEndDateID("2027-12-01T23:59:59+07:00");
    expect(formatted).toContain("2027");
    expect(formatBatchEndDateID(null)).toBeNull();
    expect(formatBatchEndDateID("invalid")).toBeNull();
  });

  it("converts between datetime-local and explicit RFC3339 WIB string", () => {
    expect(formatDatetimeLocalToBackend("2027-12-01T23:59")).toBe(
      "2027-12-01T23:59:00+07:00"
    );
    expect(formatDatetimeLocalToBackend("2027-12-01T23:59:30")).toBe(
      "2027-12-01T23:59:30+07:00"
    );
    expect(toWibDatetimeLocalValue("2027-12-01T23:59:59+07:00")).toBe(
      "2027-12-01T23:59"
    );
  });
});
