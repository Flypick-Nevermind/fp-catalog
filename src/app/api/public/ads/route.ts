import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import type { PublicAdSlot } from "@/types/database";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const visitorId = request.cookies.get("fp_visitor")?.value;
  const headers: HeadersInit = {};

  if (visitorId) {
    headers["Cookie"] = `fp_visitor=${encodeURIComponent(visitorId)}`;
  }

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    headers["X-Forwarded-For"] = forwardedFor;
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/public/ads`, {
      method: "GET",
      headers,
      cache: "no-store",
    });

    const parsed = await parseApiResponse<{ slots?: PublicAdSlot[] }>(res);
    if (!parsed.ok) {
      return NextResponse.json(
        { slots: [null, null, null] },
        { status: 200 }
      );
    }

    const rawSlots = Array.isArray(parsed.data?.slots)
      ? parsed.data.slots
      : [null, null, null];
    const slots: PublicAdSlot[] = [
      rawSlots[0] ?? null,
      rawSlots[1] ?? null,
      rawSlots[2] ?? null,
    ];

    return NextResponse.json({ slots }, { status: 200 });
  } catch {
    return NextResponse.json({ slots: [null, null, null] }, { status: 200 });
  }
}
