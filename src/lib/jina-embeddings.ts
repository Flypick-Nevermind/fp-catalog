/**
 * Helper server-side untuk menghasilkan vector embedding gambar menggunakan Jina AI (jina-clip-v2, 1024 dimensi).
 * HANYA dipanggil di sisi server (API routes / Server Actions).
 */

const JINA_EMBEDDINGS_URL = "https://api.jina.ai/v1/embeddings";
export const JINA_CLIP_MODEL = "jina-clip-v2";
export const JINA_CLIP_DIMENSIONS = 1024;

interface JinaEmbeddingItem {
  object: string;
  index: number;
  embedding: number[];
}

interface JinaEmbeddingResponse {
  model: string;
  data: JinaEmbeddingItem[];
  detail?: string;
}

/**
 * Mengonversi array angka menjadi format string vector Postgres (`[0.1,0.2,...]`).
 */
export function formatVectorForPg(embedding: number[]): string {
  return `[${embedding.join(",")}]`;
}

/**
 * Menghasilkan embedding 1024-dimensi untuk satu gambar (URL publik atau base64 data URI).
 */
export async function generateImageEmbedding(
  imageInput: string
): Promise<number[]> {
  const apiKey = process.env.JINA_API_KEY;
  if (!apiKey) {
    throw new Error("JINA_API_KEY belum dikonfigurasi di environment variables.");
  }

  const response = await fetch(JINA_EMBEDDINGS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: JINA_CLIP_MODEL,
      input: [{ image: imageInput }],
    }),
    cache: "no-store",
  });

  const payload = (await response.json()) as JinaEmbeddingResponse;

  if (!response.ok || !payload.data?.[0]?.embedding) {
    throw new Error(
      payload.detail || `Jina API error (${response.status})`
    );
  }

  return payload.data[0].embedding;
}

/**
 * Menghasilkan embedding secara batch untuk daftar URL gambar (misalnya saat menyimpan produk di admin).
 * Mengembalikan Map<imageUrl, vectorString> dan mengabaikan gambar yang gagal agar tidak memblokir penyimpanan produk.
 */
export async function generateImageEmbeddingsMap(
  imageUrls: string[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const apiKey = process.env.JINA_API_KEY;
  const uniqueUrls = Array.from(new Set(imageUrls.filter(Boolean)));

  if (!apiKey || uniqueUrls.length === 0) {
    return result;
  }

  try {
    const response = await fetch(JINA_EMBEDDINGS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: JINA_CLIP_MODEL,
        input: uniqueUrls.map((url) => ({ image: url })),
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      console.warn(
        `[visual-search] Batch embedding gagal (${response.status}), lanjut tanpa embedding.`
      );
      return result;
    }

    const payload = (await response.json()) as JinaEmbeddingResponse;
    for (const item of payload.data || []) {
      const url = uniqueUrls[item.index];
      if (url && Array.isArray(item.embedding)) {
        result.set(url, formatVectorForPg(item.embedding));
      }
    }
  } catch (error) {
    console.warn("[visual-search] Gagal generate batch embedding:", error);
  }

  return result;
}
