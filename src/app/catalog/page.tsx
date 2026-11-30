import React from "react";
import CatalogClient from "@/components/CatalogClient";
import {
  fetchAllPublicProducts,
  fetchPublicCategories,
} from "@/lib/public-api";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CatalogPage() {
  const categories = await fetchPublicCategories();
  const { items: products } = await fetchAllPublicProducts(categories);

  return <CatalogClient products={products} categories={categories} />;
}
