import { describe, expect, it } from "vitest";
import {
  computeMaxAgeFromIso,
  decodeJwtUser,
  extractCookieValue,
  isJwtNotExpired,
} from "@/lib/auth-token";

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

describe("auth-token helpers", () => {
  it("isJwtNotExpired checks exp with skew", () => {
    const future = Math.floor(Date.now() / 1000) + 3600;
    const past = Math.floor(Date.now() / 1000) - 60;
    expect(isJwtNotExpired(makeJwt({ exp: future }))).toBe(true);
    expect(isJwtNotExpired(makeJwt({ exp: past }))).toBe(false);
    expect(isJwtNotExpired("invalid.token")).toBe(false);
  });

  it("decodeJwtUser extracts email, role, and display_name", () => {
    const token = makeJwt({
      email: "admin@flypick.id",
      role: "superadmin",
      display_name: "Super Admin",
    });
    expect(decodeJwtUser(token)).toEqual({
      email: "admin@flypick.id",
      role: "superadmin",
      display_name: "Super Admin",
    });
    expect(decodeJwtUser(makeJwt({ email: "only@email.com" }))).toBeNull();
  });

  it("extractCookieValue parses specific cookie from Set-Cookie header", () => {
    const header =
      "fp_admin_session=abc123; Path=/; HttpOnly, fp_aio_refresh=xyz789; Path=/; HttpOnly";
    expect(extractCookieValue(header, "fp_aio_refresh")).toBe("xyz789");
    expect(extractCookieValue(header, "missing")).toBeNull();
  });

  it("computeMaxAgeFromIso returns positive seconds or fallback", () => {
    const futureIso = new Date(Date.now() + 120_000).toISOString();
    const maxAge = computeMaxAgeFromIso(futureIso, 999);
    expect(maxAge).toBeGreaterThan(100);
    expect(maxAge).toBeLessThanOrEqual(120);
    expect(computeMaxAgeFromIso(undefined, 999)).toBe(999);
  });
});
