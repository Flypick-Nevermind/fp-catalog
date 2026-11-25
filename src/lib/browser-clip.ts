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
 */
export async function generateBrowserClipEmbedding(
  imageDataUrl: string,
  onProgress?: (message: string) => void
): Promise<number[]> {
  const { processor, visionModel, RawImage } = await getClipBundle(onProgress);

  onProgress?.("Menganalisis gambar...");
  const image = await RawImage.fromURL(imageDataUrl);
  const imageInputs = await processor(image);
  const { image_embeds } = await visionModel(imageInputs);

  const rawArray = Array.from(image_embeds.data as Float32Array);
  return l2Normalize(rawArray);
}
