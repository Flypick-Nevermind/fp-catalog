import { NextRequest, NextResponse } from "next/server";
import { supabasePublic } from "@/lib/supabase";
import {
  formatVectorForPg,
  generateClipImageEmbedding,
  generateImageEmbedding,
  getVisualSearchProvider,
} from "@/lib/jina-embeddings";

export const dynamic = "force-dynamic";

interface MatchRow {
  product_id: string;
  similarity: number;
}

function filterRelevantMatches(
  rows: MatchRow[],
  minThreshold: number,
  maxGapFromTop = 0.09,
  maxResults = 10,
  maxConsecutiveDrop = 0.06
) {
  if (!rows || rows.length === 0) return [];
  const sorted = [...rows]
    .map((r) => ({
      product_id: r.product_id,
      similarity: Number(r.similarity),
    }))
    .sort((a, b) => b.similarity - a.similarity);

  const topScore = sorted[0].similarity;
  if (topScore < minThreshold) return [];

  const dynamicFloor = Math.max(minThreshold, topScore - maxGapFromTop);
  const results: MatchRow[] = [];

  for (let i = 0; i < sorted.length && results.length < maxResults; i++) {
    const item = sorted[i];
    if (item.similarity < dynamicFloor) break;

    // Deteksi drop-off tajam antar peringkat berurutan (memisahkan klaster produk asli vs noise warna/background)
    if (i > 0 && sorted[i - 1].similarity - item.similarity > maxConsecutiveDrop) {
      break;
    }

    results.push(item);
  }

  return results;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      image?: unknown;
      embedding?: unknown;
    };

    // Mode 1: Client-side browser CLIP mengirimkan vektor 512-dimensi langsung
    if (Array.isArray(body.embedding)) {
      if (body.embedding.length !== 512) {
        return NextResponse.json(
          { error: "Dimensi vektor tidak valid (harus 512)." },
          { status: 400 }
        );
      }

      const validVector = body.embedding.every(
        (v) => typeof v === "number" && Number.isFinite(v)
      );
      if (!validVector) {
        return NextResponse.json(
          { error: "Format vektor tidak valid." },
          { status: 400 }
        );
      }

      const clipThreshold = 0.72;
      const { data, error } = await supabasePublic.rpc(
        "match_products_by_clip",
        {
          query_embedding: formatVectorForPg(body.embedding as number[]),
          match_threshold: clipThreshold,
          match_count: 24,
        }
      );

      if (error) {
        console.error("[visual-search] Supabase CLIP RPC error:", error);
        return NextResponse.json(
          { error: "Gagal mencocokkan gambar ke database katalog." },
          { status: 500 }
        );
      }

      const matches = filterRelevantMatches(
        (data as MatchRow[]) || [],
        clipThreshold,
        0.09,
        10,
        0.06
      );

      return NextResponse.json({ matches, provider: "browser" });
    }

    // Mode 2: Server-side (Jina AI default atau Self-Hosted URL)
    const provider = getVisualSearchProvider();

    if (provider === "selfhosted" && !process.env.SELF_HOSTED_EMBEDDING_URL) {
      return NextResponse.json(
        {
          error:
            "SELF_HOSTED_EMBEDDING_URL belum dikonfigurasi di environment variables.",
        },
        { status: 503 }
      );
    }

    if (provider === "jina" && !process.env.JINA_API_KEY) {
      return NextResponse.json(
        { error: "Fitur pencarian gambar belum dikonfigurasi (JINA_API_KEY)." },
        { status: 503 }
      );
    }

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

    const embedding =
      provider === "selfhosted"
        ? await generateClipImageEmbedding(image)
        : await generateImageEmbedding(image);

    const rpcName =
      provider === "selfhosted"
        ? "match_products_by_clip"
        : "match_products_by_image";

    const matchThreshold = provider === "selfhosted" ? 0.72 : 0.44;

    const { data, error } = await supabasePublic.rpc(rpcName, {
      query_embedding: formatVectorForPg(embedding),
      match_threshold: matchThreshold,
      match_count: 24,
    });

    if (error) {
      console.error("[visual-search] Supabase RPC error:", error);
      return NextResponse.json(
        { error: "Gagal mencocokkan gambar ke database katalog." },
        { status: 500 }
      );
    }

    const matches = filterRelevantMatches(
      (data as MatchRow[]) || [],
      matchThreshold,
      provider === "selfhosted" ? 0.09 : 0.11,
      10,
      0.06
    );

    return NextResponse.json({ matches, provider });
  } catch (err) {
    console.error("[visual-search] Unexpected error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat memproses gambar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
