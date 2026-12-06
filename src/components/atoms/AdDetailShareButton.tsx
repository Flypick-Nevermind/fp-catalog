"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { trackAdEvent } from "@/lib/public-ads";

interface AdDetailShareButtonProps {
  adId: string;
  adName: string;
}

export default function AdDetailShareButton({
  adId,
  adName,
}: AdDetailShareButtonProps) {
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

  const getAdUrl = () => {
    if (typeof window !== "undefined") {
      return window.location.href;
    }
    const baseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    return `${baseUrl}/ads/${adId}`;
  };

  const handleCopyLink = async () => {
    const url = getAdUrl();
    try {
      await navigator.clipboard.writeText(url);
      markCopied();
    } catch {
      const input = document.createElement("input");
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      markCopied();
    }
    void trackAdEvent(adId, "share");
  };

  const handleShare = async () => {
    const url = getAdUrl();
    const shareText = `Cek promo ${adName}:`;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: adName,
          text: shareText,
          url,
        });
        void trackAdEvent(adId, "share");
        return;
      } catch {
        return;
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(
      `${shareText}\n${url}`
    )}`;
    void trackAdEvent(adId, "share");
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={handleCopyLink}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            <span className="text-emerald-700 dark:text-emerald-400">
              Link Tersalin!
            </span>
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
        onClick={handleShare}
        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
      >
        <Share2 className="h-3.5 w-3.5" />
        <span>Bagikan</span>
      </button>
    </div>
  );
}
