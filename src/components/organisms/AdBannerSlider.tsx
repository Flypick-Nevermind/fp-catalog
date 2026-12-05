"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { trackAdEvent } from "@/lib/public-ads";
import type { PublicAdSlot, PublicAdSlotItem } from "@/types/database";

interface AdBannerSliderProps {
  slots: PublicAdSlot[];
  autoSlideMs?: number;
  className?: string;
}

export default function AdBannerSlider({
  slots,
  autoSlideMs = 5000,
  className = "",
}: AdBannerSliderProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const firedImpressionsRef = useRef<Set<string>>(new Set());

  const activeSlots = useMemo(
    () => slots.filter((s): s is PublicAdSlotItem => Boolean(s?.id)),
    [slots]
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  // Pastikan index selalu valid jika jumlah slot berubah
  useEffect(() => {
    if (currentIndex >= activeSlots.length) {
      setCurrentIndex(0);
    }
  }, [activeSlots.length, currentIndex]);

  // Pantau visibilitas slider di viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || activeSlots.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsVisible(entry.isIntersecting);
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [activeSlots.length]);

  // Fire impression 1x per ad saat slider visible dan slide tersebut sedang aktif
  useEffect(() => {
    if (!isVisible) return;
    const activeAd = activeSlots[currentIndex];
    if (!activeAd?.id) return;
    if (firedImpressionsRef.current.has(activeAd.id)) return;

    firedImpressionsRef.current.add(activeAd.id);
    void trackAdEvent(activeAd.id, "impression");
  }, [isVisible, currentIndex, activeSlots]);

  // Auto-slide jika ada lebih dari 1 iklan
  useEffect(() => {
    if (activeSlots.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeSlots.length);
    }, autoSlideMs);
    return () => clearInterval(timer);
  }, [activeSlots.length, autoSlideMs, isPaused]);

  if (activeSlots.length === 0) return null;

  const goPrev = () => {
    setCurrentIndex(
      (prev) => (prev - 1 + activeSlots.length) % activeSlots.length
    );
  };

  const goNext = () => {
    setCurrentIndex((prev) => (prev + 1) % activeSlots.length);
  };

  const handleSlideClick = (adId: string) => {
    void trackAdEvent(adId, "click");
    router.push(`/ads/${adId}`);
  };

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className={`group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-100 shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      {/* Track Slides */}
      <div
        className="flex transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${currentIndex * 100}%)` }}
      >
        {activeSlots.map((ad, idx) => (
          <button
            key={ad.id}
            type="button"
            onClick={() => handleSlideClick(ad.id)}
            aria-label={`Lihat promo iklan ${idx + 1}`}
            className="relative aspect-[21/7] max-h-64 w-full shrink-0 cursor-pointer overflow-hidden text-left sm:aspect-[24/6]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ad.image_url}
              alt={`Banner Promo ${idx + 1}`}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.01]"
            />
          </button>
        ))}
      </div>

      {/* Badge Sponsored */}
      <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-slate-900/70 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white backdrop-blur-xs">
        Sponsored
      </span>

      {/* Kontrol Panah & Dot Indikator jika > 1 slide */}
      {activeSlots.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Slide sebelumnya"
            className="absolute top-1/2 left-2.5 -translate-y-1/2 rounded-full bg-slate-900/55 p-1.5 text-white opacity-0 backdrop-blur-xs transition hover:bg-slate-900/80 group-hover:opacity-100 sm:p-2"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={goNext}
            aria-label="Slide berikutnya"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full bg-slate-900/55 p-1.5 text-white opacity-0 backdrop-blur-xs transition hover:bg-slate-900/80 group-hover:opacity-100 sm:p-2"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <div className="absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5">
            {activeSlots.map((ad, idx) => (
              <button
                key={ad.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Pilih slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all ${
                  idx === currentIndex
                    ? "w-6 bg-white shadow-sm"
                    : "w-2 bg-white/55 hover:bg-white/80"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
