#!/usr/bin/env node
/**
 * Script backfill untuk mengisi kolom `embedding` pada tabel `product_images`
 * yang masih bernilai NULL menggunakan Jina AI (jina-clip-v2, 1024 dimensi).
 *
 * Dilengkapi auto-throttle, timeout, dan auto-retry saat terkena rate limit
 * Jina Free Tier (100.000 tokens/menit). Aman dihentikan (Ctrl+C) dan dijalankan ulang.
 *
 * Cara pakai:
 *   node scripts/backfill-embeddings.mjs
 */

import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.resolve(process.cwd(), ".env"));
loadEnvFile(path.resolve(process.cwd(), ".env.local"));

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const JINA_API_KEY = process.env.JINA_API_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !JINA_API_KEY) {
  console.error(
    "Missing env vars. Pastikan NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, dan JINA_API_KEY sudah ada di .env"
  );
  process.exit(1);
}

const JINA_MODEL = "jina-clip-v2";
const REQUEST_DELAY_MS = 3500; // ~17 gambar/menit agar aman di bawah 100k token/menit
const RATE_LIMIT_WAIT_MS = 62000; // Tunggu 62 detik jika tetap terkena limit per menit
const MAX_RETRIES = 5;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchUnembeddedBatch(limit = 500) {
  const url = `${SUPABASE_URL}/rest/v1/product_images?select=id,image_url&is_primary=eq.true&embedding=is.null&order=created_at.asc&limit=${limit}`;
  const res = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gagal mengambil product_images (${res.status}): ${text}`);
  }

  return res.json();
}

async function generateJinaEmbeddingWithRetry(imageUrl) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch("https://api.jina.ai/v1/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${JINA_API_KEY}`,
      },
      body: JSON.stringify({
        model: JINA_MODEL,
        input: [{ image: imageUrl }],
      }),
      signal: AbortSignal.timeout(45000),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status === 429 || (data?.detail && data.detail.includes("rate limit"))) {
      const retryAfterSec = Number(res.headers.get("retry-after"));
      const waitMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000 + 2000
          : RATE_LIMIT_WAIT_MS;
      console.log(
        `⏳ Terkena rate limit Jina (${attempt}/${MAX_RETRIES}). Menunggu ${Math.round(
          waitMs / 1000
        )} detik sebelum lanjut...`
      );
      await sleep(waitMs);
      continue;
    }

    if (res.status === 401 || res.status === 402 || res.status === 403) {
      const err = new Error(
        data?.detail || `Kuota token Jina habis atau API key tidak valid (${res.status}).`
      );
      err.isFatalQuota = true;
      throw err;
    }

    if (!res.ok || !data?.data?.[0]?.embedding) {
      throw new Error(data?.detail || `Jina API error ${res.status}`);
    }

    return data.data[0].embedding;
  }

  throw new Error("Melebihi batas percobaan ulang (rate limit).");
}

async function updateImageEmbedding(id, embedding) {
  const vectorString = `[${embedding.join(",")}]`;
  const url = `${SUPABASE_URL}/rest/v1/product_images?id=eq.${encodeURIComponent(id)}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ embedding: vectorString }),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gagal update row ${id} (${res.status}): ${text}`);
  }
}

async function main() {
  console.log("Memulai backfill embedding gambar (mode aman rate-limit)...");

  let totalProcessed = 0;
  let successCount = 0;
  let failCount = 0;
  const failedIds = new Set();

  while (true) {
    const batch = (await fetchUnembeddedBatch(200)).filter(
      (row) => !failedIds.has(row.id)
    );

    if (batch.length === 0) {
      break;
    }

    console.log(
      `\nMengambil ${batch.length} gambar yang belum ter-index...`
    );

    for (const row of batch) {
      totalProcessed += 1;
      try {
        const embedding = await generateJinaEmbeddingWithRetry(row.image_url);
        await updateImageEmbedding(row.id, embedding);
        successCount += 1;
        console.log(`[#${totalProcessed}] OK: ${row.id}`);
      } catch (err) {
        if (err?.isFatalQuota) {
          console.error(`\n⛔ Berhenti: ${err.message}`);
          console.log(
            `Ringkasan sementara — Berhasil: ${successCount}, Gagal: ${failCount}. Semua foto yang sudah berhasil tetap tersimpan aman di Supabase.`
          );
          process.exit(1);
        }
        failCount += 1;
        failedIds.add(row.id);
        console.error(`[#${totalProcessed}] GAGAL (${row.id}): ${err.message}`);
      }

      await sleep(REQUEST_DELAY_MS);
    }
  }

  console.log(
    `\nSelesai! Berhasil: ${successCount}, Gagal: ${failCount}, Total diproses: ${totalProcessed}`
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
