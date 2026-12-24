import imageCompression from "browser-image-compression";

const AUTO_COMPRESS_THRESHOLD_BYTES = 1.5 * 1024 * 1024;

/**
 * Mengompresi gambar bukti pembayaran di browser agar foto kamera HP (> 1.5 MB)
 * mengecil otomatis ke WebP <= 1.5 MB tanpa mengorbankan keterbacaan angka transfer.
 */
export async function compressPaymentProofImage(file: File): Promise<File> {
  if (file.size <= AUTO_COMPRESS_THRESHOLD_BYTES) {
    return file;
  }

  try {
    const compressedBlob = await imageCompression(file, {
      maxSizeMB: 1.5,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: "image/webp",
      initialQuality: 0.85,
    });

    const cleanBase =
      (file.name || "bukti-transfer")
        .replace(/\.[^/.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, "-")
        .slice(0, 48) || "bukti-transfer";

    const compressedFile = new File([compressedBlob], `${cleanBase}.webp`, {
      type: "image/webp",
    });

    return compressedFile.size < file.size ? compressedFile : file;
  } catch {
    return file;
  }
}
