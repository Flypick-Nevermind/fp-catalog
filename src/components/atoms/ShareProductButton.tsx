"use client";

import React, { useEffect, useRef, useState } from "react";
import { Share2, Copy, Check } from "lucide-react";
import { formatIDR } from "@/lib/utils";

interface ShareProductButtonProps {
  productName: string;
  productSlug: string;
  productPrice: number;
  productSku?: string | null;
}

export default function ShareProductButton({
  productName,
  productSlug,
  productPrice,
  productSku,
}: ShareProductButtonProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const markCopied = () => {
    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
  };

  const getProductUrl = () => {
    if (typeof window !== "undefined") {
      return window.location.href;
    }
    const baseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    return `${baseUrl}/product/${productSlug}`;
  };

  const handleCopyLink = async () => {
    const url = getProductUrl();
    try {
      await navigator.clipboard.writeText(url);
      markCopied();
    } catch {
      // Fallback jika clipboard API tidak diizinkan
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      markCopied();
    }
  };

  const handleNativeShare = async () => {
    const url = getProductUrl();
    const shareTitle = `${productName} — ${formatIDR(productPrice)}`;
    const skuPart = productSku ? ` [SKU: ${productSku}]` : "";
    const shareText = `Cek produk ${productName}${skuPart} (${formatIDR(
      productPrice
    )}) di katalog kami:`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url,
        });
        return;
      } catch {
        // Pengguna membatalkan dialog share native
        return;
      }
    }

    // Fallback ke share WhatsApp jika browser tidak mendukung Web Share API
    const waShareUrl = `https://wa.me/?text=${encodeURIComponent(
      `${shareText}\n${url}`
    )}`;
    window.open(waShareUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            <span className="text-emerald-700">Link Tersalin!</span>
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 text-slate-500" />
            <span>Salin Link</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={handleNativeShare}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      >
        <Share2 className="h-3.5 w-3.5 text-slate-500" />
        <span>Bagikan</span>
      </button>
    </div>
  );
}

