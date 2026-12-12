import React from "react";
import CatalogClient from "@/components/organisms/CatalogClient";
import CatalogComingSoon from "@/components/organisms/CatalogComingSoon";
import {
  getCatalogLaunchEnv,
  isCatalogPreLaunch,
  resolveCatalogLaunchConfig,
} from "@/lib/catalog-launch";
import {
  fetchPublicCategories,
  fetchPublicProductsPaged,
} from "@/lib/public-api";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const launchEnv = getCatalogLaunchEnv();
  const launchConfig = resolveCatalogLaunchConfig(launchEnv);

  if (
    isCatalogPreLaunch(Date.now(), launchEnv) &&
    launchConfig.launchAtMs !== null
  ) {
    return <CatalogComingSoon launchAtMs={launchConfig.launchAtMs} />;
  }

  const [categories, firstPage] = await Promise.all([
    fetchPublicCategories(),
    fetchPublicProductsPaged({ page: 1, perPage: 20 }),
  ]);

  const categoriesMap = new Map(categories.map((c) => [c.id, c]));
  const initialProducts = firstPage.items.map((p) => ({
    ...p,
    categories:
      p.category_id && categoriesMap.has(p.category_id)
        ? categoriesMap.get(p.category_id) ?? null
        : p.categories ?? null,
  }));

  return (
    <CatalogClient
      products={initialProducts}
      totalProducts={firstPage.total}
      categories={categories}
    />
  );
}
