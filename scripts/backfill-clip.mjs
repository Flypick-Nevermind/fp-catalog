#!/usr/bin/env node
/**
 * Script backfill LOKAL (100% gratis, tanpa API eksternal & tanpa batas token)
 * untuk mengisi kolom `embedding_clip` (512-dim) pada semua foto di `product_images`
 * menggunakan @huggingface/transformers (`Xenova/clip-vit-base-patch32`).
 *
 * Cara pakai:
 *   node scripts/backfill-clip.mjs
 */

import fs from "node:fs";
import path from "node:path";
import {
  AutoProcessor,
  CLIPVisionModelWithProjection,
  RawImage,
  env,
} from "@huggingface/transformers";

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

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  console.error(
    "Missing env vars. Pastikan NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY sudah ada di .env"
  );
  process.exit(1);
}

const MODEL_ID = "Xenova/clip-vit-base-patch32";
env.allowLocalModels = false;

function l2Normalize(vec) {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

async function fetchUnembeddedBatch(limit = 200) {
  const url = `${SUPABASE_URL}/rest/v1/product_images?select=id,image_url&embedding_clip=is.null&order=created_at.asc&limit=${limit}`;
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

async function updateClipEmbedding(id, embedding) {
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
    body: JSON.stringify({ embedding_clip: vectorString }),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Gagal update row ${id} (${res.status}): ${text}`);
  }
}

async function main() {
  console.log(`Memuat model lokal ${MODEL_ID} (download pertama kali ~87MB)...`);
  const [processor, visionModel] = await Promise.all([
    AutoProcessor.from_pretrained(MODEL_ID),
    CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, { dtype: "q8" }),
  ]);
  console.log("Model siap! Memulai backfill ke kolom embedding_clip...\n");

  let totalProcessed = 0;
  let successCount = 0;
  let failCount = 0;
  const failedIds = new Set();

  while (true) {
    const rows = (await fetchUnembeddedBatch(200)).filter(
      (row) => !failedIds.has(row.id)
    );

    if (rows.length === 0) break;

    for (const row of rows) {
      totalProcessed += 1;
      try {
        const image = await RawImage.fromURL(row.image_url);
        const imageInputs = await processor(image);
        const { image_embeds } = await visionModel(imageInputs);
        const normalized = l2Normalize(Array.from(image_embeds.data));

        await updateClipEmbedding(row.id, normalized);
        successCount += 1;
        console.log(`[#${totalProcessed}] OK: ${row.id}`);
      } catch (err) {
        failCount += 1;
        failedIds.add(row.id);
        console.error(`[#${totalProcessed}] GAGAL (${row.id}): ${err.message}`);
      }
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
