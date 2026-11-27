"use client";

/**
 * Client-side CLIP Vision embedding generator menggunakan @huggingface/transformers.
 * Model hanya di-load secara lazy saat user benar-benar memakai fitur scan gambar,
 * lalu di-cache otomatis oleh browser.
 */

const CLIP_MODEL_ID = "Xenova/clip-vit-base-patch32";

interface ClipPipelineBundle {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  processor: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  visionModel: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  RawImage: any;
}

let cachedBundlePromise: Promise<ClipPipelineBundle> | null = null;

function l2Normalize(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq) || 1;
  return vec.map((v) => v / norm);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Gagal memuat gambar untuk analisis."));
    img.src = src;
  });
}

/**
 * Memotong latar belakang polos (auto-crop subjek) dan menyiapkan crop fokus tengah
 * agar CLIP lebih menilai bentuk & detail objek dibanding latar belakangnya.
 */
async function buildSubjectFocusedDataUrls(
  imageDataUrl: string
): Promise<string[]> {
  if (typeof document === "undefined") return [imageDataUrl];

  try {
    const img = await loadHtmlImage(imageDataUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return [imageDataUrl];

    // Analisis pada resolusi kecil agar cepat
    const sampleScale = Math.min(1, 256 / Math.max(w, h));
    const sw = Math.max(16, Math.round(w * sampleScale));
    const sh = Math.max(16, Math.round(h * sampleScale));

    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = sw;
    sampleCanvas.height = sh;
    const sCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
    if (!sCtx) return [imageDataUrl];

    sCtx.drawImage(img, 0, 0, sw, sh);
    const { data } = sCtx.getImageData(0, 0, sw, sh);

    // Ambil sampel warna tepi (4 sudut) untuk mendeteksi latar belakang polos
    const cornerCoords = [
      [1, 1],
      [sw - 2, 1],
      [1, sh - 2],
      [sw - 2, sh - 2],
    ];
    const corners = cornerCoords.map(([cx, cy]) => {
      const idx = (cy * sw + cx) * 4;
      return [data[idx], data[idx + 1], data[idx + 2]];
    });

    const bgR = Math.round(corners.reduce((s, c) => s + c[0], 0) / 4);
    const bgG = Math.round(corners.reduce((s, c) => s + c[1], 0) / 4);
    const bgB = Math.round(corners.reduce((s, c) => s + c[2], 0) / 4);

    // Cek apakah 4 sudut cukup seragam (menandakan background polos/studio)
    const maxCornerDiff = Math.max(
      ...corners.map(
        ([r, g, b]) => Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB)
      )
    );

    let cropX = 0;
    let cropY = 0;
    let cropW = w;
    let cropH = h;

    if (maxCornerDiff < 60) {
      let minX = sw;
      let minY = sh;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const idx = (y * sw + x) * 4;
          const diff =
            Math.abs(data[idx] - bgR) +
            Math.abs(data[idx + 1] - bgG) +
            Math.abs(data[idx + 2] - bgB);
          if (diff > 36) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX > minX && maxY > minY) {
        const boxW = (maxX - minX + 1) / sw;
        const boxH = (maxY - minY + 1) / sh;
        // Terapkan crop hanya jika bounding box objek valid (tidak terlalu kecil / penuh)
        if (boxW >= 0.18 && boxH >= 0.18 && (boxW < 0.92 || boxH < 0.92)) {
          const padX = Math.round(((maxX - minX) / sw) * w * 0.06);
          const padY = Math.round(((maxY - minY) / sh) * h * 0.06);
          cropX = Math.max(0, Math.floor((minX / sw) * w) - padX);
          cropY = Math.max(0, Math.floor((minY / sh) * h) - padY);
          const right = Math.min(w, Math.ceil(((maxX + 1) / sw) * w) + padX);
          const bottom = Math.min(h, Math.ceil(((maxY + 1) / sh) * h) + padY);
          cropW = Math.max(16, right - cropX);
          cropH = Math.max(16, bottom - cropY);
        }
      }
    }

    const renderCrop = (rx: number, ry: number, rw: number, rh: number) => {
      const c = document.createElement("canvas");
      c.width = rw;
      c.height = rh;
      const ctx = c.getContext("2d");
      if (!ctx) return imageDataUrl;
      ctx.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);
      return c.toDataURL("image/jpeg", 0.9);
    };

    const subjectUrl =
      cropX === 0 && cropY === 0 && cropW === w && cropH === h
        ? imageDataUrl
        : renderCrop(cropX, cropY, cropW, cropH);

    // Crop tengah 78% dari area subjek untuk menekan sisa background di tepi
    const insetX = Math.round(cropW * 0.11);
    const insetY = Math.round(cropH * 0.11);
    const centerUrl = renderCrop(
      cropX + insetX,
      cropY + insetY,
      Math.max(16, cropW - insetX * 2),
      Math.max(16, cropH - insetY * 2)
    );

    return [subjectUrl, centerUrl];
  } catch {
    return [imageDataUrl];
  }
}

async function getClipBundle(
  onProgress?: (message: string) => void
): Promise<ClipPipelineBundle> {
  if (cachedBundlePromise) {
    return cachedBundlePromise;
  }

  cachedBundlePromise = (async () => {
    onProgress?.("Menyiapkan model AI (hanya sekali di awal)...");
    const cdnUrl = "https://esm.sh/@huggingface/transformers@4.3.2";
    const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } =
      await import(/* webpackIgnore: true */ cdnUrl);

    env.allowLocalModels = false;
    env.useBrowserCache = true;

    const progressCallback = (info: {
      status?: string;
      progress?: number;
      file?: string;
    }) => {
      if (
        info.status === "progress" &&
        typeof info.progress === "number" &&
        info.file?.endsWith(".onnx")
      ) {
        onProgress?.(
          `Mengunduh model AI (${Math.round(info.progress)}%)...`
        );
      }
    };

    const [processor, visionModel] = await Promise.all([
      AutoProcessor.from_pretrained(CLIP_MODEL_ID),
      CLIPVisionModelWithProjection.from_pretrained(CLIP_MODEL_ID, {
        dtype: "q8",
        progress_callback: progressCallback,
      }),
    ]);

    return { processor, visionModel, RawImage };
  })().catch((err) => {
    cachedBundlePromise = null;
    throw err;
  });

  return cachedBundlePromise;
}

/**
 * Menghasilkan vector embedding 512-dimensi L2-normalized dari Data URL gambar di browser.
 * Menggunakan auto-crop subjek + bobot fokus tengah untuk mengurangi pengaruh latar belakang.
 */
export async function generateBrowserClipEmbedding(
  imageDataUrl: string,
  onProgress?: (message: string) => void
): Promise<number[]> {
  const { processor, visionModel, RawImage } = await getClipBundle(onProgress);

  onProgress?.("Menganalisis bentuk produk...");
  const crops = await buildSubjectFocusedDataUrls(imageDataUrl);

  const embedCrop = async (url: string): Promise<number[]> => {
    const image = await RawImage.fromURL(url);
    const imageInputs = await processor(image);
    const { image_embeds } = await visionModel(imageInputs);
    return l2Normalize(Array.from(image_embeds.data as Float32Array));
  };

  if (crops.length === 1) {
    return embedCrop(crops[0]);
  }

  const [subjectEmbed, centerEmbed] = await Promise.all([
    embedCrop(crops[0]),
    embedCrop(crops[1]),
  ]);

  // 65% bentuk utuh subjek + 35% area tengah (menekan noise latar belakang di tepi)
  const combined = subjectEmbed.map(
    (val, idx) => val * 0.65 + centerEmbed[idx] * 0.35
  );
  return l2Normalize(combined);
}
