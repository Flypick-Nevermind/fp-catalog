"use client";

import React from "react";
import { Category } from "@/types/database";
import { buildCategoryTree } from "@/lib/category-utils";

interface CategorySelectOptionsProps {
  categories: Category[];
  /** Label untuk opsi kategori induk di dalam optgroup (mis. "Semua Squishy" atau "Squishy (Umum)"). */
  parentGroupOptionSuffix?: string;
  /** Opsional peta jumlah produk per category_id (untuk tampilan filter). */
  counts?: Record<string, number>;
}

/**
 * Merender daftar <option> dan <optgroup> 2-level untuk elemen <select> kategori.
 * Kategori tanpa sub-kategori dirender sebagai <option> biasa;
 * kategori yang memiliki sub-kategori dirender sebagai <optgroup> agar terstruktur.
 */
export default function CategorySelectOptions({
  categories,
  parentGroupOptionSuffix = "(Umum)",
  counts,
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

        return (
          <optgroup key={parent.id} label={parent.name}>
            <option value={parent.id}>
              {parent.name} {parentGroupOptionSuffix}
              {formatCount(parent.id)}
            </option>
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
