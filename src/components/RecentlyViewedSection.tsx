"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Clock, Trash2 } from "lucide-react";
import {
  clearRecentlyViewed,
  getRecentlyViewed,
  RecentlyViewedItem,
} from "@/lib/recently-viewed";
import { formatIDR } from "@/lib/utils";

interface RecentlyViewedSectionProps {
  excludeProductId?: string;
}

export default function RecentlyViewedSection({
  excludeProductId,
}: RecentlyViewedSectionProps) {
  const [items, setItems] = useState<RecentlyViewedItem[]>([]);

  useEffect(() => {
    const all = getRecentlyViewed();
    setItems(
      excludeProductId ? all.filter((x) => x.id !== excludeProductId) : all
    );
  }, [excludeProductId]);

  if (items.length === 0) return null;

  return (
    <section className="mt-10 border-t border-slate-200 pt-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-slate-500" />
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">
            Terakhir Dilihat
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            clearRecentlyViewed();
            setItems([]);
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
        >
          <Trash2 className="h-3 w-3" />
          <span>Hapus Riwayat</span>
        </button>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <Link
            key={item.id}
            href={`/product/${item.slug}`}
            className="group w-40 shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md sm:w-44"
          >
            <div className="aspect-square overflow-hidden bg-slate-100">
              {item.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[11px] text-slate-400">
                  No Image
                </div>
              )}
            </div>
            <div className="p-3">
              {item.categoryName && (
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  {item.categoryName}
                </p>
              )}
              <p className="mt-0.5 line-clamp-1 text-xs font-bold text-slate-900">
                {item.name}
              </p>
              <p className="mt-1 text-xs font-extrabold text-slate-900">
                {formatIDR(item.price)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
