"use client";

import React, { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { trackAdEvent } from "@/lib/public-ads";
import type { PublicAdSlot } from "@/types/database";

interface AdBannerSlotProps {
  slot: PublicAdSlot;
  variant?: "hero" | "middle" | "sidebar";
  className?: string;
}

export default function AdBannerSlot({
  slot,
  variant = "hero",
  className = "",
}: AdBannerSlotProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const impressionFiredRef = useRef<string | null>(null);

  useEffect(() => {
    if (!slot?.id) return;
    const el = containerRef.current;
    if (!el) return;

    // Reset guard jika id iklan pada slot berubah
    if (impressionFiredRef.current === slot.id) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && impressionFiredRef.current !== slot.id) {
            impressionFiredRef.current = slot.id;
            void trackAdEvent(slot.id, "impression");
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [slot?.id]);

  if (!slot) return null;

  const handleClick = () => {
    void trackAdEvent(slot.id, "click");
    router.push(`/ads/${slot.id}`);
  };

  const sizeClasses =
    variant === "hero"
      ? "aspect-[21/7] sm:aspect-[24/6] max-h-60"
      : variant === "middle"
      ? "aspect-[21/7] sm:aspect-[24/6] max-h-52"
      : "aspect-[16/6] max-h-44";

  return (
    <div
      ref={containerRef}
      className={`group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      <button
        type="button"
        onClick={handleClick}
        aria-label="Lihat promo iklan"
        className={`relative block w-full cursor-pointer overflow-hidden text-left ${sizeClasses}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={slot.image_url}
          alt="Banner Promo"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.01]"
        />
        <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-slate-900/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
          Sponsored
        </span>
      </button>
    </div>
  );
}
