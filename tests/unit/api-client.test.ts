import { afterEach, describe, expect, it } from "vitest";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import { DEFAULT_API_BASE_URL } from "@/constants/api";

describe("api-client", () => {
  const originalPublic = process.env.NEXT_PUBLIC_API_BASE_URL;
  const originalServer = process.env.API_BASE_URL;

  afterEach(() => {
    process.env.NEXT_PUBLIC_API_BASE_URL = originalPublic;
    process.env.API_BASE_URL = originalServer;
  });

  it("getApiBaseUrl trims trailing slashes and falls back to default", () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/// ";
    expect(getApiBaseUrl()).toBe("https://api.example.com");

    delete process.env.NEXT_PUBLIC_API_BASE_URL;
    delete process.env.API_BASE_URL;
    expect(getApiBaseUrl()).toBe(DEFAULT_API_BASE_URL);
  });

  it("parseApiResponse handles success, error payload, and invalid JSON", async () => {
    const okRes = new Response(
      JSON.stringify({ success: true, data: { id: "1" } }),
      { status: 200 }
    );
    expect(await parseApiResponse<{ id: string }>(okRes)).toEqual({
      ok: true,
      status: 200,
      data: { id: "1" },
      errorMessage: null,
    });

    const errRes = new Response(
      JSON.stringify({
        success: false,
        error: { code: 400, message: "Data tidak valid" },
      }),
      { status: 400 }
    );
    expect(await parseApiResponse(errRes)).toEqual({
      ok: false,
      status: 400,
      data: null,
      errorMessage: "Data tidak valid",
    });

    const badJsonRes = new Response("not-json", { status: 502 });
    expect(await parseApiResponse(badJsonRes)).toEqual({
      ok: false,
      status: 502,
      data: null,
      errorMessage: "Permintaan ke server gagal (HTTP 502).",
    });
  });
});
