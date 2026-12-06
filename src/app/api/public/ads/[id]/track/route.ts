import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api-client";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: { id: string } }
) {
  const { id } = context.params;
  if (!id) {
    return NextResponse.json({ error: "Invalid ad id" }, { status: 400 });
  }

  const ALLOWED_EVENTS = new Set(["impression", "click", "share"]);
  let body: { event?: string } = {};
  try {
    body = (await request.json()) as { event?: string };
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!body.event || !ALLOWED_EVENTS.has(body.event)) {
    return NextResponse.json({ error: "Invalid event type" }, { status: 400 });
  }

  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };

  const visitorId = request.cookies.get("fp_visitor")?.value;
  if (visitorId) {
    headers["Cookie"] = `fp_visitor=${encodeURIComponent(visitorId)}`;
  }

  const clientIp = request.headers.get("x-real-ip") || request.ip;
  if (clientIp) {
    headers["X-Forwarded-For"] = clientIp;
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/ads/${encodeURIComponent(id)}/track`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ event: body.event }),
        cache: "no-store",
      }
    );

    if (res.status === 204) {
      return new NextResponse(null, { status: 204 });
    }

    return new NextResponse(null, { status: res.status });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}
