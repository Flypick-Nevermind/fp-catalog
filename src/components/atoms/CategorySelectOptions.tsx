"use client";

import React from "react";
import { Category } from "@/types/database";
import { buildCategoryTree } from "@/lib/category-utils";

interface CategorySelectOptionsProps {
  categories: Category[];
  /** Jumlah produk langsung pada masing-masing category_id (tanpa akumulasi sub-kategori). */
  directCounts?: Record<string, number>;
  /** Opsional peta jumlah produk untuk ditampilkan di sebelah nama kategori. */
  counts?: Record<string, number>;
  /** ID kategori yang sedang terpilih (menjaga opsi induk tetap tampil bila masih dipakai). */
  selectedCategoryId?: string | null;
  /** Jika true, selalu tampilkan opsi induk "(Semua)" meskipun directCounts tidak lengkap (mis. server-side pagination). */
  alwaysShowParentOption?: boolean;
}

/**
 * Merender daftar <option> dan <optgroup> 2-level untuk elemen <select> kategori.
 * Untuk kategori induk yang punya sub-kategori, opsi induk "(Umum)" hanya ditampilkan
 * selama masih ada produk langsung di induk tersebut (atau sedang terpilih), dan otomatis
 * hilang ketika semua produk sudah masuk ke sub-kategori.
 */
export default function CategorySelectOptions({
  categories,
  directCounts,
  counts,
  selectedCategoryId,
  alwaysShowParentOption = false,
}: CategorySelectOptionsProps) {
  const tree = buildCategoryTree(categories);

  const formatCount = (id: string) =>
    counts ? ` (${counts[id] || 0})` : "";

  return (
    <>
      {tree.map(({ parent, children }) => {
        if (children.length === 0) {
          return (
            <option key={parent.id} value={parent.id}>
              {parent.name}
              {formatCount(parent.id)}
            </option>
          );
        }

        const directCount = directCounts?.[parent.id] ?? 0;
        const showParentOption =
          alwaysShowParentOption ||
          directCount > 0 ||
          selectedCategoryId === parent.id;

        return (
          <optgroup key={parent.id} label={parent.name}>
            {showParentOption && (
              <option value={parent.id}>
                {parent.name} (Semua)
                {counts ? ` (${directCount})` : ""}
              </option>
            )}
            {children.map((child) => (
              <option key={child.id} value={child.id}>
                {child.name}
                {formatCount(child.id)}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}
