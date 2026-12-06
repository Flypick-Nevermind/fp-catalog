import { NextRequest, NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/api-client";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const upstreamParams = new URLSearchParams();

  const q = searchParams.get("q");
  const sku = searchParams.get("sku");
  const categoryId = searchParams.get("category_id");
  const rawPage = Number(searchParams.get("page") || "1");
  const rawPerPage = Number(searchParams.get("per_page") || "20");
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.trunc(rawPage) : 1;
  const perPage =
    Number.isFinite(rawPerPage) && rawPerPage >= 1
      ? Math.min(100, Math.trunc(rawPerPage))
      : 20;

  if (q) upstreamParams.set("q", q);
  if (sku) upstreamParams.set("sku", sku);
  if (categoryId) upstreamParams.set("category_id", categoryId);
  upstreamParams.set("page", String(page));
  upstreamParams.set("per_page", String(perPage));

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/public/products?${upstreamParams.toString()}`,
      {
        method: "GET",
        cache: "no-store",
        headers: { accept: "application/json" },
      }
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { success: false, error: { message: "Gagal mengambil produk publik" } },
      { status: 502 }
    );
  }
}
