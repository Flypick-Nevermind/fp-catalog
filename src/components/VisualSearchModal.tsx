"use client";

import React, { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { Camera, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { generateBrowserClipEmbedding } from "@/lib/browser-clip";

const IS_BROWSER_CLIP =
  process.env.NEXT_PUBLIC_VISUAL_SEARCH_PROVIDER === "browser";

interface VisualSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSearchComplete: (
    previewUrl: string,
    matches: Record<string, number>
  ) => void;
}

function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca file gambar."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

export default function VisualSearchModal({
  isOpen,
  onClose,
  onSearchComplete,
}: VisualSearchModalProps) {
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    "Mencari produk yang mirip..."
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClose = () => {
    if (isProcessing) return;
    setErrorMessage(null);
    setPreviewUrl(null);
    onClose();
  };

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setErrorMessage("File harus berupa gambar (JPG, PNG, atau WebP).");
      return;
    }

    setErrorMessage(null);
    setStatusMessage("Mencari produk yang mirip...");
    setIsProcessing(true);

    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: 0.4,
        maxWidthOrHeight: 768,
        useWebWorker: true,
        fileType: "image/jpeg",
      });

      const dataUrl = await fileToDataUrl(compressed);
      setPreviewUrl(dataUrl);

      let requestBody: Record<string, unknown>;
      if (IS_BROWSER_CLIP) {
        const embedding = await generateBrowserClipEmbedding(
          dataUrl,
          (msg) => setStatusMessage(msg)
        );
        setStatusMessage("Mencocokkan dengan katalog...");
        requestBody = { embedding };
      } else {
        requestBody = { image: dataUrl };
      }

      const response = await fetch("/api/visual-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      const result = (await response.json()) as {
        matches?: { product_id: string; similarity: number }[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || "Gagal mencari produk dengan gambar.");
      }

      const matchMap: Record<string, number> = {};
      for (const item of result.matches || []) {
        matchMap[item.product_id] = item.similarity;
      }

      setPreviewUrl(null);
      setIsProcessing(false);
      onSearchComplete(dataUrl, matchMap);
    } catch (err) {
      setIsProcessing(false);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memproses gambar."
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void processImageFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processImageFile(file);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="visual-search-title"
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
              <Sparkles className="h-3 w-3" />
              <span>AI Visual Search</span>
            </div>
            <h2
              id="visual-search-title"
              className="mt-1.5 text-lg font-extrabold text-slate-900"
            >
              Cari Produk Pakai Foto
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload screenshot atau foto barang untuk menemukan produk yang
              paling mirip di katalog.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isProcessing}
            aria-label="Tutup pencarian gambar"
            className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dropzone / Preview */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isProcessing) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-emerald-500 bg-emerald-50/60"
              : "border-slate-200 bg-slate-50/70"
          }`}
        >
          {isProcessing ? (
            <div className="flex flex-col items-center gap-3 py-2">
              {previewUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewUrl}
                  alt="Preview scan"
                  className="h-24 w-24 rounded-xl object-cover shadow-sm ring-1 ring-slate-200"
                />
              )}
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>{statusMessage}</span>
              </div>
              <p className="text-[11px] text-slate-500">
                Menganalisis bentuk, warna, dan detail visual
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-xs ring-1 ring-slate-200/80">
                <ImagePlus className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-slate-800">
                Tarik &amp; lepas foto ke sini
              </p>
              <p className="mt-1 text-xs text-slate-500">
                atau pilih langsung dari galeri / kamera
              </p>

              <div className="mt-5 flex w-full flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98]"
                >
                  <ImagePlus className="h-4 w-4" />
                  <span>Pilih Foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:bg-slate-50 active:scale-[0.98]"
                >
                  <Camera className="h-4 w-4 text-emerald-600" />
                  <span>Kamera</span>
                </button>
              </div>
            </>
          )}
        </div>

        {errorMessage && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {errorMessage}
          </div>
        )}

        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </div>
  );
}
