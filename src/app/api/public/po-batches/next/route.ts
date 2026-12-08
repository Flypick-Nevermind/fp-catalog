import { NextResponse } from "next/server";
import { getApiBaseUrl, parseApiResponse } from "@/lib/api-client";
import type { PoBatchOut } from "@/lib/po-batch";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await fetch(`${getApiBaseUrl()}/public/po-batches/next`, {
      method: "GET",
      headers: {
        accept: "application/json",
      },
      cache: "no-store",
    });

    // Backend mengembalikan 404 jika belum ada batch aktif yang belum lewat.
    // Kembalikan 200 dengan data: null agar UI publik bersih tanpa error 404 di console.
    if (res.status === 404) {
      return NextResponse.json(
        { success: true, data: null },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const parsed = await parseApiResponse<PoBatchOut>(res);
    if (!parsed.ok || !parsed.data) {
      return NextResponse.json(
        { success: true, data: null },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    const clean: PoBatchOut = {
      id: parsed.data.id,
      title: parsed.data.title,
      description: parsed.data.description ?? "",
      end_date: parsed.data.end_date,
    };

    return NextResponse.json(
      { success: true, data: clean },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { success: true, data: null },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }
}
