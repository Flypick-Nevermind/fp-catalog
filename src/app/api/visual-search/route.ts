import { NextRequest, NextResponse } from "next/server";
import { supabasePublic } from "@/lib/supabase";
import {
  formatVectorForPg,
  generateImageEmbedding,
} from "@/lib/jina-embeddings";

export const dynamic = "force-dynamic";

interface MatchRow {
  product_id: string;
  similarity: number;
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.JINA_API_KEY) {
      return NextResponse.json(
        { error: "Fitur pencarian gambar belum dikonfigurasi (JINA_API_KEY)." },
        { status: 503 }
      );
    }

    const body = (await request.json()) as { image?: unknown };
    const image = typeof body.image === "string" ? body.image.trim() : "";

    if (!image) {
      return NextResponse.json(
        { error: "Gambar tidak boleh kosong." },
        { status: 400 }
      );
    }

    // Batasi ukuran payload (~6MB string) untuk mencegah abuse
    if (image.length > 6 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran gambar terlalu besar. Maksimal 4MB." },
        { status: 413 }
      );
    }

    const embedding = await generateImageEmbedding(image);

    const { data, error } = await supabasePublic.rpc(
      "match_products_by_image",
      {
        query_embedding: formatVectorForPg(embedding),
        match_threshold: 0.38,
        match_count: 24,
      }
    );

    if (error) {
      console.error("[visual-search] Supabase RPC error:", error);
      return NextResponse.json(
        { error: "Gagal mencocokkan gambar ke database katalog." },
        { status: 500 }
      );
    }

    const matches = ((data as MatchRow[]) || []).map((row) => ({
      product_id: row.product_id,
      similarity: Number(row.similarity),
    }));

    return NextResponse.json({ matches });
  } catch (err) {
    console.error("[visual-search] Unexpected error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memproses gambar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
