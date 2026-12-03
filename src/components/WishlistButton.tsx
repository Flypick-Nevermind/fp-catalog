"use client";

import React from "react";
import { Heart } from "lucide-react";
import { useWishlist } from "@/context/WishlistContext";
import { cn } from "@/lib/utils";

interface WishlistButtonProps {
  productId: string;
  showLabel?: boolean;
  className?: string;
}

export default function WishlistButton({
  productId,
  showLabel = false,
  className,
}: WishlistButtonProps) {
  const { isFavorite, toggleFavorite } = useWishlist();
  const active = isFavorite(productId);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(productId);
      }}
      aria-label={active ? "Hapus dari favorit" : "Simpan ke favorit"}
      title={active ? "Hapus dari favorit" : "Simpan ke favorit"}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl border transition active:scale-95",
        showLabel ? "px-3 py-2 text-xs font-semibold" : "h-8 w-8 rounded-full",
        active
          ? "border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-400"
          : "border-slate-200 bg-white/90 text-slate-500 hover:border-rose-200 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:text-rose-400",
        className
      )}
    >
      <Heart className={cn("h-4 w-4", active && "fill-current")} />
      {showLabel && <span>{active ? "Tersimpan" : "Favorit"}</span>}
    </button>
  );
}
