"use client";

import { CATALOG_ITEMS_PER_LOAD as ITEMS_PER_LOAD } from "@/constants/api";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Search,
  X,
  ArrowUpRight,
  PackageOpen,
  PackageSearch,
  Sparkles,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShoppingBag,
  Plus,
  Check,
  SlidersHorizontal,
  RotateCcw,
  ShieldCheck,
  MessageCircle,
  Camera,
  Heart,
  ChevronRight,
  Tag,
  Banknote,
  LayoutGrid,
  Link2,
} from "lucide-react";
import { Category, Product, PublicAdSlot } from "@/types/database";
import { formatIDR, cn } from "@/lib/utils";
import {
  getCatalogVariantSwatches,
  getVariantPriceSummary,
} from "@/lib/variant-utils";
import {
  buildCategoryTree,
  getCategoryPathLabel,
  getInclusiveCategoryIds,
  resolveCategoryProductCounts,
} from "@/lib/category-utils";
import { useInquiryCart } from "@/context/InquiryCartContext";
import { useWishlist } from "@/context/WishlistContext";
import {
  fetchPublicProductsForCategoryFilter,
  fetchPublicProductsPaged,
} from "@/lib/public-api";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import WishlistButton from "@/components/atoms/WishlistButton";
import RecentlyViewedSection from "@/components/molecules/RecentlyViewedSection";
import PoBatchBanner from "@/components/molecules/PoBatchBanner";
import AdBannerSlider from "@/components/organisms/AdBannerSlider";
import { fetchPublicAdSlots } from "@/lib/public-ads";

type SortOption =
  | "random"
  | "newest"
  | "oldest"
  | "price-asc"
  | "price-desc"
  | "name-asc"
  | "name-desc";

type PriceRangeOption =
  | "all"
  | "under-100k"
  | "100k-250k"
  | "250k-500k"
  | "above-500k";

const PRICE_RANGE_OPTIONS: {
  value: PriceRangeOption;
  label: string;
  shortLabel: string;
}[] = [
  { value: "all", label: "Semua Harga", shortLabel: "Semua Harga" },
  { value: "under-100k", label: "Di bawah Rp 100 rb", shortLabel: "< Rp 100 rb" },
  { value: "100k-250k", label: "Rp 100 rb – 250 rb", shortLabel: "100 – 250 rb" },
  { value: "250k-500k", label: "Rp 250 rb – 500 rb", shortLabel: "250 – 500 rb" },
  { value: "above-500k", label: "Di atas Rp 500 rb", shortLabel: "> Rp 500 rb" },
];

/**
 * Menghasilkan hash skor deterministik untuk produk berdasarkan seed acak.
 * Memastikan urutan acak tetap stabil selama sesi berlangsung dan saat kembali dari detail produk.
 */
function getProductRandomScore(id: string, seed: number): number {
  let hash = seed;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return hash;
}

interface CatalogClientProps {
  products: Product[];
  totalProducts?: number;
  categories: Category[];
  storeName?: string;
}

export default function CatalogClient({
  products,
  totalProducts,
  categories,
  storeName = process.env.NEXT_PUBLIC_STORE_NAME || "FLYPICK",
}: CatalogClientProps) {
  const { addItem, isInCart, setIsDrawerOpen, totalCount, items: cartItems } =
    useInquiryCart();
  const { favoriteIds } = useWishlist();

  const [loadedProducts, setLoadedProducts] = useState<Product[]>(products);
  const [serverPage, setServerPage] = useState(1);
  const [serverTotal, setServerTotal] = useState(
    totalProducts ?? products.length
  );
  const [hasMoreServer, setHasMoreServer] = useState(
    (totalProducts ?? products.length) > products.length
  );
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isFiltering, setIsFiltering] = useState(false);

  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [loadedServerQuery, setLoadedServerQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [priceRange, setPriceRange] = useState<PriceRangeOption>("all");
  const [sortBy, setSortBy] = useState<SortOption>("random");
  const [visibleCount, setVisibleCount] = useState<number>(ITEMS_PER_LOAD);
  const [highlightedSlug, setHighlightedSlug] = useState<string | null>(null);
  const [randomSeed, setRandomSeed] = useState<number | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [showStickyFilterBtn, setShowStickyFilterBtn] = useState(false);
  const [adSlots, setAdSlots] = useState<PublicAdSlot[]>([null, null, null]);
  const [selectedVariantByProductId, setSelectedVariantByProductId] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let active = true;
    fetchPublicAdSlots().then((slots) => {
      if (active) setAdSlots(slots);
    });
    return () => {
      active = false;
    };
  }, []);

  const isRestoringRef = useRef(true);
  const isInitialMountRef = useRef(true);

  const prevFilterRef = useRef({ searchQuery: "", selectedCategory: "all" });
  const filterVersionRef = useRef(0);
  const catalogContentRef = useRef<HTMLDivElement>(null);
  const filterTriggerAreaRef = useRef<HTMLDivElement>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const productBatchMapRef = useRef<Map<string, number>>(
    new Map(products.map((p) => [p.id, 1]))
  );

  const resolveCategoryIdForApi = useCallback(
    (catVal: string): string | undefined => {
      if (!catVal || catVal === "all" || catVal === "inquiry_cart") {
        return undefined;
      }
      const matched = categories.find(
        (c) => c.id === catVal || c.slug === catVal
      );
      return matched?.id ?? catVal;
    },
    [categories]
  );

  // Fetch ulang halaman 1 dari backend saat searchQuery (debounced) atau selectedCategory berubah
  useEffect(() => {
    if (
      prevFilterRef.current.searchQuery === searchQuery &&
      prevFilterRef.current.selectedCategory === selectedCategory
    ) {
      return;
    }
    prevFilterRef.current = { searchQuery, selectedCategory };
    filterVersionRef.current += 1;

    if (selectedCategory === "inquiry_cart" || onlyFavorites) {
      setIsFiltering(false);
      return;
    }

    let cancelled = false;
    setIsFiltering(true);
    const delay = searchQuery.trim() ? 300 : 0;

    const timer = setTimeout(async () => {
      try {
        const res = await fetchPublicProductsForCategoryFilter({
          q: searchQuery.trim() || undefined,
          categoryId: resolveCategoryIdForApi(selectedCategory),
          page: 1,
          perPage: ITEMS_PER_LOAD,
          categories,
          forceAll: sortBy !== "random" || priceRange !== "all",
        });
        if (cancelled) return;
        productBatchMapRef.current.clear();
        res.items.forEach((p) => productBatchMapRef.current.set(p.id, 1));
        setLoadedProducts(res.items);
        setLoadedServerQuery(searchQuery.trim().toLowerCase());
        setServerPage(1);
        setServerTotal(res.total);
        setHasMoreServer(
          !res.isComplete &&
            res.items.length >= ITEMS_PER_LOAD &&
            res.items.length < res.total
        );
        setVisibleCount(ITEMS_PER_LOAD);
      } finally {
        if (!cancelled) {
          setIsFiltering(false);
        }
      }
    }, delay);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    searchQuery,
    selectedCategory,
    onlyFavorites,
    categories,
    resolveCategoryIdForApi,
    sortBy,
    priceRange,
  ]);

  // Saat pengguna memilih sorting non-random atau filter rentang harga dan masih ada produk di server,
  // muat seluruh halaman produk agar urutan (mis. Terbaru - Terlama / Termurah) akurat untuk semua katalog.
  useEffect(() => {
    if (sortBy === "random" && priceRange === "all") return;
    if (!hasMoreServer || selectedCategory === "inquiry_cart" || onlyFavorites) {
      return;
    }

    let cancelled = false;
    const version = ++filterVersionRef.current;
    setIsFiltering(true);

    (async () => {
      try {
        const res = await fetchPublicProductsForCategoryFilter({
          q: searchQuery.trim() || undefined,
          categoryId: resolveCategoryIdForApi(selectedCategory),
          page: 1,
          perPage: 100,
          categories,
          forceAll: true,
        });
        if (cancelled || version !== filterVersionRef.current) return;
        productBatchMapRef.current.clear();
        res.items.forEach((p) => productBatchMapRef.current.set(p.id, 1));
        setLoadedProducts(res.items);
        setLoadedServerQuery(searchQuery.trim().toLowerCase());
        setServerPage(1);
        setServerTotal(res.total);
        setHasMoreServer(false);
        setVisibleCount(ITEMS_PER_LOAD);
      } finally {
        if (!cancelled && version === filterVersionRef.current) {
          setIsFiltering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    sortBy,
    priceRange,
    hasMoreServer,
    selectedCategory,
    onlyFavorites,
    searchQuery,
    categories,
    resolveCategoryIdForApi,
  ]);

  // 1. Pulihkan posisi scroll, filter kategori, harga, pencarian, dan pagination dari sessionStorage
  useEffect(() => {
    let rafId: number | null = null;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;
    let t3: ReturnType<typeof setTimeout> | null = null;
    let highlightTimer: ReturnType<typeof setTimeout> | null = null;

    try {
      // Jika halaman di-refresh/reload langsung, mulai ulang dari filter & sorting default
      const navEntries = performance.getEntriesByType?.("navigation") as
        | PerformanceNavigationTiming[]
        | undefined;
      if (navEntries?.[0]?.type === "reload") {
        sessionStorage.removeItem("fp_catalog_scroll_state");
        isRestoringRef.current = false;
        setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
        return;
      }

      const raw = sessionStorage.getItem("fp_catalog_scroll_state");
      if (!raw) {
        isRestoringRef.current = false;
        setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
        return;
      }

      const saved = JSON.parse(raw);
      // Valid jika disimpan kurang dari 3 jam yang lalu
      if (!saved || Date.now() - (saved.timestamp || 0) > 3 * 60 * 60 * 1000) {
        sessionStorage.removeItem("fp_catalog_scroll_state");
        isRestoringRef.current = false;
        setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
        return;
      }

      isRestoringRef.current = true;
      if (typeof saved.searchQuery === "string") {
        setSearchQuery(saved.searchQuery);
      }
      if (typeof saved.selectedCategory === "string") {
        setSelectedCategory(saved.selectedCategory);
      }
      if (typeof saved.priceRange === "string") {
        setPriceRange(saved.priceRange as PriceRangeOption);
      }
      if (saved.sortBy) {
        setSortBy(saved.sortBy);
      }
      if (saved.randomSeed !== undefined && saved.randomSeed !== null) {
        setRandomSeed(saved.randomSeed);
      } else {
        setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
      }
      if (
        typeof saved.visibleCount === "number" &&
        saved.visibleCount > ITEMS_PER_LOAD
      ) {
        setVisibleCount(saved.visibleCount);
      }
      if (saved.lastClickedSlug) {
        setHighlightedSlug(saved.lastClickedSlug);
      }

      const targetSlug = saved.lastClickedSlug;
      const targetScrollY = saved.scrollY;

      const performScroll = () => {
        if (targetSlug) {
          const el = document.getElementById(`product-${targetSlug}`);
          if (el) {
            el.scrollIntoView({ block: "center", behavior: "auto" });
            return true;
          }
        }
        if (typeof targetScrollY === "number" && targetScrollY > 0) {
          window.scrollTo({ top: targetScrollY, behavior: "auto" });
          return true;
        }
        return false;
      };

      // Eksekusi pemulihan scroll segera setelah render dan beberapa delay pendek
      rafId = requestAnimationFrame(() => {
        performScroll();
        t1 = setTimeout(performScroll, 50);
        t2 = setTimeout(performScroll, 150);
        t3 = setTimeout(() => {
          isRestoringRef.current = false;
          // Konsumsi state satu kali agar refresh atau kunjungan ulang berikutnya kembali ke default
          try {
            sessionStorage.removeItem("fp_catalog_scroll_state");
          } catch {}
        }, 400);
      });

      // Hilangkan penanda highlight produk setelah 2.5 detik
      if (targetSlug) {
        highlightTimer = setTimeout(() => {
          setHighlightedSlug(null);
        }, 2500);
      }
    } catch (e) {
      console.error("Gagal merestorasi status katalog:", e);
      isRestoringRef.current = false;
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
      if (t3) clearTimeout(t3);
      if (highlightTimer) clearTimeout(highlightTimer);
    };
  }, []);

  // Jika sedang memfilter "Titipan Saya" atau "Favorit" lalu item terakhir dihapus,
  // otomatis kembalikan ke semua produk agar tidak terjebak di "Produk Tidak Ditemukan".
  useEffect(() => {
    if (selectedCategory === "inquiry_cart" && cartItems.length === 0) {
      setSelectedCategory("all");
    }
  }, [selectedCategory, cartItems.length]);

  useEffect(() => {
    if (onlyFavorites && favoriteIds.length === 0) {
      setOnlyFavorites(false);
    }
  }, [onlyFavorites, favoriteIds.length]);

  // 2. Reset jumlah produk yang tampil ke 12 HANYA jika pengguna manual mengubah filter/pencarian
  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    if (isRestoringRef.current) {
      return;
    }
    setVisibleCount(ITEMS_PER_LOAD);
  }, [searchQuery, selectedCategory, priceRange, sortBy]);

  // Helper scroll halus ke awal daftar produk saat filter diklik dari sidebar
  const scrollToCatalogTop = useCallback(() => {
    if (!catalogContentRef.current) return;
    const rect = catalogContentRef.current.getBoundingClientRect();
    // Jika bagian atas daftar produk sudah terlewat ke atas layar, scroll kembali ke atas katalog
    if (rect.top < 80) {
      catalogContentRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, []);

  const handleSelectCategory = useCallback(
    (categoryId: string) => {
      setSelectedCategory(categoryId);
      scrollToCatalogTop();
    },
    [scrollToCatalogTop]
  );

  const handleSelectPriceRange = useCallback(
    (range: PriceRangeOption) => {
      setPriceRange(range);
      scrollToCatalogTop();
    },
    [scrollToCatalogTop]
  );

  // Simpan status katalog sebelum pengguna berpindah ke halaman detail produk
  const handleProductClick = useCallback(
    (slug: string) => {
      try {
        const state = {
          searchQuery,
          selectedCategory,
          priceRange,
          sortBy,
          visibleCount,
          scrollY: window.scrollY,
          lastClickedSlug: slug,
          randomSeed,
          timestamp: Date.now(),
        };
        sessionStorage.setItem(
          "fp_catalog_scroll_state",
          JSON.stringify(state)
        );
      } catch {
        // ignore
      }
    },
    [searchQuery, selectedCategory, priceRange, sortBy, visibleCount, randomSeed]
  );

  // Reset filter pencarian, kategori, harga, & urutan ke default
  const handleClearFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("all");
    setPriceRange("all");
    setOnlyFavorites(false);
    setSortBy("random");
    setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
    try {
      sessionStorage.removeItem("fp_catalog_scroll_state");
    } catch {}
    scrollToCatalogTop();
  }, [scrollToCatalogTop]);

  // Reset katalog secara penuh jika pengguna mengklik Logo FP Catalog di navbar
  const handleResetCatalog = useCallback(() => {
    try {
      sessionStorage.removeItem("fp_catalog_scroll_state");
    } catch {}
    isRestoringRef.current = false;
    setSearchQuery("");
    setSelectedCategory("all");
    setPriceRange("all");
    setOnlyFavorites(false);
    setSortBy("random");
    setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
    setVisibleCount(ITEMS_PER_LOAD);
    setHighlightedSlug(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const filteredAndSortedProducts = useMemo(() => {
    const inclusiveCategoryIds =
      selectedCategory !== "all" && selectedCategory !== "inquiry_cart"
        ? getInclusiveCategoryIds(categories, selectedCategory)
        : null;

    const filtered = loadedProducts.filter((product) => {
      const matchesCategory =
        selectedCategory === "all"
          ? true
          : selectedCategory === "inquiry_cart"
          ? cartItems.some((ci) => ci.id === product.id)
          : Boolean(
              (product.category_id &&
                inclusiveCategoryIds?.has(product.category_id)) ||
                product.categories?.slug === selectedCategory
            );

      if (!matchesCategory) return false;

      // Filter rentang harga
      if (priceRange !== "all") {
        const price = Number(product.price);
        if (priceRange === "under-100k" && price >= 100000) return false;
        if (
          priceRange === "100k-250k" &&
          (price < 100000 || price > 250000)
        )
          return false;
        if (
          priceRange === "250k-500k" &&
          (price <= 250000 || price > 500000)
        )
          return false;
        if (priceRange === "above-500k" && price <= 500000) return false;
      }

      if (onlyFavorites && !favoriteIds.includes(product.id)) {
        return false;
      }

      const query = searchQuery.trim().toLowerCase();
      if (!query) return true;

      if (
        selectedCategory !== "inquiry_cart" &&
        !onlyFavorites &&
        loadedServerQuery === query
      ) {
        return true;
      }

      const matchesName = product.name.toLowerCase().includes(query);
      const matchesSku = product.sku?.toLowerCase().includes(query) ?? false;
      const matchesDesc = product.description?.toLowerCase().includes(query);
      const matchesCheapestVariant =
        product.cheapest_variant?.name.toLowerCase().includes(query) ||
        (product.cheapest_variant?.sku?.toLowerCase().includes(query) ?? false);
      const matchesVariants =
        product.variants?.some(
          (variant) =>
            variant.name.toLowerCase().includes(query) ||
            (variant.sku?.toLowerCase().includes(query) ?? false)
        ) ?? false;
      const matchesCategoryName = getCategoryPathLabel(
        categories,
        product.category_id,
        product.categories?.name
      )
        .toLowerCase()
        .includes(query);

      return (
        matchesName ||
        matchesSku ||
        matchesDesc ||
        matchesCheapestVariant ||
        matchesVariants ||
        matchesCategoryName
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "random": {
          if (randomSeed === null) return 0;
          const batchA = productBatchMapRef.current.get(a.id) ?? 1;
          const batchB = productBatchMapRef.current.get(b.id) ?? 1;
          if (batchA !== batchB) return batchA - batchB;
          const scoreA = getProductRandomScore(a.id, randomSeed);
          const scoreB = getProductRandomScore(b.id, randomSeed);
          return scoreA !== scoreB ? scoreA - scoreB : a.id.localeCompare(b.id);
        }
        case "newest": {
          const timeDiff =
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
          return timeDiff !== 0 ? timeDiff : b.id.localeCompare(a.id);
        }
        case "oldest": {
          const timeDiff =
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          return timeDiff !== 0 ? timeDiff : a.id.localeCompare(b.id);
        }
        case "price-asc":
          return Number(a.price) - Number(b.price);
        case "price-desc":
          return Number(b.price) - Number(a.price);
        case "name-asc":
          return a.name.localeCompare(b.name, "id-ID");
        case "name-desc":
          return b.name.localeCompare(a.name, "id-ID");
        default:
          return 0;
      }
    });
  }, [
    loadedProducts,
    categories,
    selectedCategory,
    priceRange,
    searchQuery,
    loadedServerQuery,
    sortBy,
    randomSeed,
    cartItems,
    onlyFavorites,
    favoriteIds,
  ]);

  const totalFiltered = filteredAndSortedProducts.length;
  const visibleProducts = filteredAndSortedProducts.slice(0, visibleCount);
  const canLoadMoreFromServer =
    selectedCategory !== "inquiry_cart" &&
    !onlyFavorites &&
    hasMoreServer &&
    loadedProducts.length < serverTotal;
  const hasMore = visibleCount < totalFiltered || canLoadMoreFromServer;
  const displayTotal =
    selectedCategory !== "inquiry_cart" &&
    !onlyFavorites &&
    priceRange === "all"
      ? serverTotal
      : totalFiltered;

  const handleLoadMore = useCallback(async () => {
    if (isLoadingMore) return;

    if (visibleCount < totalFiltered) {
      setVisibleCount((prev) =>
        Math.min(totalFiltered, prev + ITEMS_PER_LOAD)
      );
      return;
    }

    if (canLoadMoreFromServer) {
      const requestVersion = filterVersionRef.current;
      setIsLoadingMore(true);
      try {
        const nextPage = serverPage + 1;
        const res = await fetchPublicProductsPaged({
          q: searchQuery.trim() || undefined,
          categoryId: resolveCategoryIdForApi(selectedCategory),
          page: nextPage,
          perPage: ITEMS_PER_LOAD,
          categories,
        });
        if (requestVersion !== filterVersionRef.current) return;
        res.items.forEach((p) => {
          if (!productBatchMapRef.current.has(p.id)) {
            productBatchMapRef.current.set(p.id, nextPage);
          }
        });
        setLoadedProducts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const uniqueNew = res.items.filter((p) => !seen.has(p.id));
          return [...prev, ...uniqueNew];
        });
        setServerPage(nextPage);
        setServerTotal(res.total);
        setHasMoreServer(
          res.items.length >= ITEMS_PER_LOAD &&
            nextPage * ITEMS_PER_LOAD < res.total
        );
        setVisibleCount((prev) => prev + ITEMS_PER_LOAD);
      } finally {
        if (requestVersion === filterVersionRef.current) {
          setIsLoadingMore(false);
        }
      }
    }
  }, [
    isLoadingMore,
    visibleCount,
    totalFiltered,
    canLoadMoreFromServer,
    serverPage,
    searchQuery,
    selectedCategory,
    categories,
    resolveCategoryIdForApi,
  ]);

  const handleLoadMoreRef = useRef(handleLoadMore);
  handleLoadMoreRef.current = handleLoadMore;

  const lastLoadTriggerRef = useRef(0);

  const shouldObserveSentinel = hasMore && !isFiltering && totalFiltered > 0;

  // Infinite Scroll otomatis saat sentinel di bawah grid masuk ke viewport (tanpa loop berulang)
  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !shouldObserveSentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || isRestoringRef.current) return;

        const now = Date.now();
        if (now - lastLoadTriggerRef.current < 500) return;
        lastLoadTriggerRef.current = now;

        handleLoadMoreRef.current();
      },
      {
        rootMargin: "0px 0px 150px 0px",
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [shouldObserveSentinel]);

  // Tampilkan tombol filter cepat saat user sudah scroll melewati area filter utama
  useEffect(() => {
    const target = filterTriggerAreaRef.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyFilterBtn(
          !entry.isIntersecting && entry.boundingClientRect.top < 80
        );
      },
      { threshold: 0 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  // Struktur pohon kategori 2-level dan hitungan inklusif untuk parent + sub-kategori
  const categoryTree = useMemo(
    () => buildCategoryTree(categories),
    [categories]
  );

  const activeParentNode = useMemo(() => {
    if (selectedCategory === "all" || selectedCategory === "inquiry_cart") {
      return null;
    }
    return (
      categoryTree.find(
        ({ parent, children }) =>
          parent.id === selectedCategory ||
          parent.slug === selectedCategory ||
          children.some(
            (c) => c.id === selectedCategory || c.slug === selectedCategory
          )
      ) || null
    );
  }, [categoryTree, selectedCategory]);

  // Hitung total produk per kategori (menghindari double-counting parent dari server)
  const categoryCounts = useMemo(
    () => resolveCategoryProductCounts(categories, products),
    [products, categories]
  );

  const activeCategoryLabel = useMemo(() => {
    if (selectedCategory === "all") return "Semua Produk";
    if (selectedCategory === "inquiry_cart") return "Titipan Saya";
    const matched = categories.find(
      (c) => c.id === selectedCategory || c.slug === selectedCategory
    );
    if (!matched) return "Kategori";
    return getCategoryPathLabel(categories, matched.id, matched.name);
  }, [selectedCategory, categories]);

  const activePriceLabel = useMemo(() => {
    if (priceRange === "all") return null;
    return (
      PRICE_RANGE_OPTIONS.find((opt) => opt.value === priceRange)?.label || null
    );
  }, [priceRange]);

  const hasActiveFilter =
    selectedCategory !== "all" ||
    priceRange !== "all" ||
    searchQuery.trim() !== "" ||
    onlyFavorites ||
    sortBy !== "random";

  const activeMobileFilterCount =
    (selectedCategory !== "all" ? 1 : 0) + (priceRange !== "all" ? 1 : 0);

  const getCoverImage = (product: Product): string | null => {
    const imgs = product.product_images;
    if (!imgs || imgs.length === 0) return null;
    const primary = imgs.find((i) => i.is_primary);
    if (primary) return primary.image_url;
    const sorted = [...imgs].sort((a, b) => a.order_index - b.order_index);
    return sorted[0]?.image_url || null;
  };

  // Komponen Isi Filter Sidebar (dipakai baik di Desktop Sidebar maupun Mobile Drawer)
  const renderFilterSections = (isMobile = false) => (
    <div className="space-y-5">
      {/* Bagian Kategori */}
      <div>
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Tag className="h-3.5 w-3.5" />
            <span>Kategori Produk</span>
          </h3>
          <span className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
            {categoryTree.length} kategori
          </span>
        </div>

        <div
          className={cn(
            "space-y-1",
            !isMobile && "max-h-[min(360px,45vh)] overflow-y-auto pr-1"
          )}
        >
          <button
            type="button"
            onClick={() => {
              handleSelectCategory("all");
              if (isMobile) setIsMobileFilterOpen(false);
            }}
            className={cn(
              "group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium transition-all",
              selectedCategory === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100/80 dark:text-slate-300"
            )}
          >
            <span className="flex items-center gap-2 truncate">
              <LayoutGrid
                className={cn(
                  "h-3.5 w-3.5 shrink-0",
                  selectedCategory === "all"
                    ? "text-white/80"
                    : "text-slate-400 group-hover:text-slate-600"
                )}
              />
              <span className="truncate">Semua Produk</span>
            </span>
            <span
              className={cn(
                "ml-2 shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums",
                selectedCategory === "all"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              )}
            >
              {totalProducts ?? products.length}
            </span>
          </button>

          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => {
                handleSelectCategory("inquiry_cart");
                if (isMobile) setIsMobileFilterOpen(false);
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold transition-all",
                selectedCategory === "inquiry_cart"
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100"
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Titipan Saya</span>
              </span>
              <span
                className={cn(
                  "ml-2 shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums",
                  selectedCategory === "inquiry_cart"
                    ? "bg-white/25 text-white"
                    : "bg-emerald-200/80 text-emerald-900"
                )}
              >
                {totalCount}
              </span>
            </button>
          )}

          {categoryTree.map(({ parent, children }) => {
            const isParentDirectlySelected =
              selectedCategory === parent.id ||
              selectedCategory === parent.slug;
            const isChildSelected = children.some(
              (c) => c.id === selectedCategory || c.slug === selectedCategory
            );
            const hasChildren = children.length > 0;
            const isExpanded =
              hasChildren && (isParentDirectlySelected || isChildSelected);
            const catProductCount =
              categoryCounts[parent.id] ||
              (parent.slug ? categoryCounts[parent.slug] : 0) ||
              0;

            return (
              <div key={parent.id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    handleSelectCategory(parent.id);
                    if (isMobile && !hasChildren) {
                      setIsMobileFilterOpen(false);
                    }
                  }}
                  className={cn(
                    "group flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-medium transition-all",
                    isParentDirectlySelected
                      ? "bg-slate-900 text-white shadow-xs"
                      : isChildSelected
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-700 hover:bg-slate-100/80 dark:text-slate-300"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {hasChildren && (
                      <ChevronRight
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                          isExpanded && "rotate-90",
                          isParentDirectlySelected
                            ? "text-white/80"
                            : "text-slate-400"
                        )}
                      />
                    )}
                    <span className="truncate">{parent.name}</span>
                  </span>
                  <span
                    className={cn(
                      "ml-2 shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums",
                      isParentDirectlySelected
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    {catProductCount}
                  </span>
                </button>

                {isExpanded && (
                  <div className="ml-3.5 space-y-0.5 border-l border-slate-200 pl-2.5 dark:border-slate-700">
                    {children.map((child) => {
                      const isSubSelected =
                        selectedCategory === child.id ||
                        selectedCategory === child.slug;
                      const subCount =
                        categoryCounts[child.id] ||
                        (child.slug ? categoryCounts[child.slug] : 0) ||
                        0;

                      return (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => {
                            handleSelectCategory(child.id);
                            if (isMobile) setIsMobileFilterOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-all",
                            isSubSelected
                              ? "bg-slate-900 text-white shadow-2xs"
                              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                isSubSelected ? "bg-white" : "bg-slate-300"
                              )}
                            />
                            <span className="truncate">{child.name}</span>
                          </span>
                          <span
                            className={cn(
                              "ml-2 shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                              isSubSelected
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {subCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bagian Rentang Harga */}
      <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
        <div className="mb-2.5 flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Banknote className="h-3.5 w-3.5" />
            <span>Rentang Harga</span>
          </h3>
          {priceRange !== "all" && (
            <button
              type="button"
              onClick={() => handleSelectPriceRange("all")}
              className="text-[11px] font-semibold text-rose-600 transition hover:text-rose-700"
            >
              Hapus
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PRICE_RANGE_OPTIONS.map((option) => {
            const isAll = option.value === "all";
            const isSelected = priceRange === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => {
                  handleSelectPriceRange(option.value);
                  if (isMobile) setIsMobileFilterOpen(false);
                }}
                aria-label={option.label}
                className={cn(
                  "rounded-xl border px-2.5 py-2 text-center text-xs font-semibold transition-all",
                  isAll && "col-span-2",
                  isSelected
                    ? isAll
                      ? "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      : "border-slate-900 bg-slate-900 text-white shadow-xs"
                    : "border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:text-slate-300"
                )}
              >
                {option.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ringkasan Keranjang Titipan di Sidebar */}
      {totalCount > 0 && (
        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
              <ShoppingBag className="h-4 w-4 text-emerald-600" />
              <span>{totalCount} Barang di Daftar Titipan</span>
            </div>
            <p className="mt-1 text-[11px] text-emerald-700">
              Siap dirangkum dan ditanyakan ke WhatsApp admin sekaligus.
            </p>
            <button
              type="button"
              onClick={() => {
                if (isMobile) setIsMobileFilterOpen(false);
                setIsDrawerOpen(true);
              }}
              className="mt-3 w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
            >
              Buka Daftar Titipan
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-slate-50 via-slate-50 to-slate-100/70 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900">
      {/* Top Trust Strip */}
      <div className="bg-slate-950 px-4 py-2 text-center text-[11px] font-medium text-slate-300">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-amber-400" />
            Produk Pilihan Terkurasi
          </span>
          <span className="hidden text-slate-600 sm:inline">&bull;</span>
          <span className="inline-flex items-center gap-1.5">
            <ShoppingBag className="h-3 w-3 text-emerald-400" />
            Titip Banyak Barang Sekaligus
          </span>
          <span className="hidden text-slate-600 sm:inline">&bull;</span>
          <span className="inline-flex items-center gap-1.5">
            <MessageCircle className="h-3 w-3 text-sky-400" />
            Konsultasi &amp; Order Langsung via WhatsApp
          </span>
        </div>
      </div>

      {/* Header dengan Brand & Instant Search Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 shadow-2xs backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <Link
            href="/catalog"
            onClick={handleResetCatalog}
            className="flex items-center gap-3 group"
          >
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200/80 transition-transform duration-300 group-hover:scale-105">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/flypick-logo.png"
                alt={storeName}
                className="h-full w-full object-cover"
              />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                {storeName}
              </span>
              <span className="block text-[11px] font-medium text-slate-500">
                Official Curated Catalog
              </span>
            </div>
          </Link>

          {/* Search Bar Instan & Tombol Titipan */}
          <div className="flex w-full items-center gap-2 sm:flex-1 sm:max-w-2xl lg:max-w-3xl">
            <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama produk, SKU, kategori, atau bahan..."
                className={cn(
                  "w-full rounded-xl border border-slate-200/90 bg-slate-100/70 py-2.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-slate-900 focus:bg-white focus:outline-none focus:ring-4 focus:ring-slate-900/5 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-slate-500 dark:focus:bg-slate-800",
                  searchQuery ? "pr-16" : "pr-10"
                )}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Bersihkan pencarian"
                  className="absolute right-9 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {showStickyFilterBtn && (
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                title="Buka Filter Katalog"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Filter</span>
                {activeMobileFilterCount > 0 && (
                  <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-slate-900 px-1 text-[10px] font-bold text-white tabular-nums">
                    {activeMobileFilterCount}
                  </span>
                )}
              </button>
            )}

            <Link
              href="/request"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              title="Titip Beli via Link Produk"
            >
              <Link2 className="h-3.5 w-3.5 text-[#2323FF] dark:text-[#00F0FF]" />
              <span className="hidden sm:inline">Request Link</span>
            </Link>

            <Link
              href="/track"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              title="Lacak Status Order"
            >
              <PackageSearch className="h-3.5 w-3.5 text-[#2323FF] dark:text-[#00F0FF]" />
              <span className="hidden sm:inline">Lacak Order</span>
            </Link>

            <ThemeToggleButton />

            {totalCount > 0 && (
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs font-bold text-emerald-900 shadow-2xs transition hover:border-emerald-300 hover:bg-emerald-100 active:scale-95"
                title="Buka Daftar Titipan"
              >
                <div className="relative">
                  <ShoppingBag className="h-4 w-4 text-emerald-600" />
                  <span className="absolute -top-2 -right-2 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-extrabold text-white ring-2 ring-white">
                    {totalCount}
                  </span>
                </div>
                <span className="hidden sm:inline">Titipan</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Banner Jadwal & Countdown PO Batch */}
        <PoBatchBanner variant="banner" className="mb-5" />

        {/* Hero Slider Iklan (3 Slot Berbobot) */}
        <AdBannerSlider slots={adSlots} className="mb-6" />

        {/* Mobile & Tablet Filter Bar (< lg) */}
        <div className="mb-6 space-y-3 lg:hidden">
          <div className="flex items-center justify-between gap-2">
            {/* Tombol Buka Drawer Filter Mobile */}
            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-slate-300"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-600" />
              <span>Filter</span>
              {activeMobileFilterCount > 0 && (
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                  {activeMobileFilterCount}
                </span>
              )}
            </button>

            {/* Dropdown Sorting Mobile */}
            <div className="relative flex min-w-0 items-center">
              <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-500" />
              <select
                value={sortBy}
                onChange={(e) => {
                  const val = e.target.value as SortOption;
                  if (val === "random") {
                    setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
                  }
                  setSortBy(val);
                }}
                aria-label="Urutkan produk"
                className="max-w-full cursor-pointer appearance-none truncate rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 focus:border-slate-900 focus:outline-none"
              >
                <option value="random">Rekomendasi Untuk Kamu</option>
                <option value="newest">Terbaru – Terlama</option>
                <option value="oldest">Terlama – Terbaru</option>
                <option value="price-asc">Termurah – Termahal</option>
                <option value="price-desc">Termahal – Termurah</option>
                <option value="name-asc">Nama: A – Z</option>
                <option value="name-desc">Nama: Z – A</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-500" />
            </div>
          </div>

          {/* Quick Horizontal Category Chips (Mobile) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={cn(
                "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all",
                selectedCategory === "all"
                  ? "bg-slate-900 text-white shadow-2xs"
                  : "border border-slate-200 bg-white text-slate-600"
              )}
            >
              Semua ({totalProducts ?? products.length})
            </button>

            {totalCount > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCategory("inquiry_cart")}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all flex items-center gap-1.5",
                  selectedCategory === "inquiry_cart"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "border border-emerald-300 bg-emerald-50 text-emerald-800"
                )}
              >
                <ShoppingBag className="h-3 w-3" />
                <span>Titipan ({totalCount})</span>
              </button>
            )}
            {categoryTree.map(({ parent, children }) => {
              const isParentActive =
                selectedCategory === parent.id ||
                selectedCategory === parent.slug ||
                children.some(
                  (c) =>
                    c.id === selectedCategory || c.slug === selectedCategory
                );
              const catProductCount =
                categoryCounts[parent.id] ||
                (parent.slug ? categoryCounts[parent.slug] : 0) ||
                0;

              return (
                <button
                  key={parent.id}
                  type="button"
                  onClick={() => setSelectedCategory(parent.id)}
                  className={cn(
                    "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all",
                    isParentActive
                      ? "bg-slate-900 text-white shadow-2xs"
                      : "border border-slate-200 bg-white text-slate-600"
                  )}
                >
                  {parent.name} ({catProductCount})
                </button>
              );
            })}
          </div>
          {activeParentNode && activeParentNode.children.length > 0 && (
            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory(activeParentNode.parent.id)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-all",
                  selectedCategory === activeParentNode.parent.id ||
                    selectedCategory === activeParentNode.parent.slug
                    ? "bg-slate-800 text-white shadow-2xs"
                    : "border border-slate-200 bg-slate-50 text-slate-600"
                )}
              >
                Semua {activeParentNode.parent.name}
              </button>
              {activeParentNode.children.map((child) => {
                const isSubActive =
                  selectedCategory === child.id ||
                  selectedCategory === child.slug;
                const subCount =
                  categoryCounts[child.id] ||
                  (child.slug ? categoryCounts[child.slug] : 0) ||
                  0;

                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setSelectedCategory(child.id)}
                    className={cn(
                      "shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-all",
                      isSubActive
                        ? "bg-slate-800 text-white shadow-2xs"
                        : "border border-slate-200 bg-slate-50 text-slate-600"
                    )}
                  >
                    {child.name} ({subCount})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Layout Katalog: Filter Panel Horizontal di Atas (Desktop) + Daftar Produk */}
        <div
          ref={catalogContentRef}
          className="flex flex-col gap-5 scroll-mt-24"
        >
          {/* Panel Filter Horizontal (Khusus Desktop lg+) */}
          <aside className="hidden w-full lg:block">
            <div className="rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              {/* Header Bar */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-2xs">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </span>
                  <span>Filter Katalog</span>
                  {activeMobileFilterCount > 0 && (
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {activeMobileFilterCount} aktif
                    </span>
                  )}
                </div>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="space-y-4 p-4">
                {/* Baris Kategori Produk (Horizontal Wrap + Bounded Scroll) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Tag className="h-3.5 w-3.5" />
                      <span>Kategori Produk</span>
                    </h3>
                    <span className="text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                      {categoryTree.length} kategori
                    </span>
                  </div>

                  <div className="flex max-h-[128px] flex-wrap gap-1.5 overflow-y-auto overscroll-contain pr-1">
                    <button
                      type="button"
                      onClick={() => handleSelectCategory("all")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                        selectedCategory === "all"
                          ? "bg-slate-900 text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      )}
                    >
                      <LayoutGrid
                        className={cn(
                          "h-3 w-3 shrink-0",
                          selectedCategory === "all"
                            ? "text-white/80"
                            : "text-slate-400"
                        )}
                      />
                      <span>Semua Produk</span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                          selectedCategory === "all"
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-600"
                        )}
                      >
                        {totalProducts ?? products.length}
                      </span>
                    </button>

                    {totalCount > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSelectCategory("inquiry_cart")}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
                          selectedCategory === "inquiry_cart"
                            ? "bg-emerald-600 text-white shadow-xs"
                            : "border border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100"
                        )}
                      >
                        <ShoppingBag className="h-3 w-3 shrink-0" />
                        <span>Titipan Saya</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                            selectedCategory === "inquiry_cart"
                              ? "bg-white/25 text-white"
                              : "bg-emerald-200/80 text-emerald-900"
                          )}
                        >
                          {totalCount}
                        </span>
                      </button>
                    )}

                    {categoryTree.map(({ parent, children }) => {
                      const isParentDirectlySelected =
                        selectedCategory === parent.id ||
                        selectedCategory === parent.slug;
                      const isChildSelected = children.some(
                        (c) =>
                          c.id === selectedCategory || c.slug === selectedCategory
                      );
                      const isActive =
                        isParentDirectlySelected || isChildSelected;
                      const catProductCount =
                        categoryCounts[parent.id] ||
                        (parent.slug ? categoryCounts[parent.slug] : 0) ||
                        0;

                      return (
                        <button
                          key={parent.id}
                          type="button"
                          onClick={() => handleSelectCategory(parent.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
                            isActive
                              ? "bg-slate-900 text-white shadow-xs"
                              : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                          )}
                        >
                          <span>{parent.name}</span>
                          <span
                            className={cn(
                              "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-slate-100 text-slate-500"
                            )}
                          >
                            {catProductCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Sub-kategori aktif (hanya muncul jika kategori induk punya anak) */}
                  {activeParentNode && activeParentNode.children.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <span className="mr-1 text-[11px] font-semibold text-slate-400">
                        {activeParentNode.parent.name}:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectCategory(activeParentNode.parent.id)
                        }
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all",
                          selectedCategory === activeParentNode.parent.id ||
                            selectedCategory === activeParentNode.parent.slug
                            ? "bg-slate-800 text-white shadow-2xs"
                            : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                        )}
                      >
                        Semua
                      </button>
                      {activeParentNode.children.map((child) => {
                        const isSubActive =
                          selectedCategory === child.id ||
                          selectedCategory === child.slug;
                        const subCount =
                          categoryCounts[child.id] ||
                          (child.slug ? categoryCounts[child.slug] : 0) ||
                          0;

                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => handleSelectCategory(child.id)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all",
                              isSubActive
                                ? "bg-slate-800 text-white shadow-2xs"
                                : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            )}
                          >
                            <span>{child.name}</span>
                            <span
                              className={cn(
                                "text-[10px] font-bold tabular-nums",
                                isSubActive ? "text-white/80" : "text-slate-400"
                              )}
                            >
                              {subCount}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Baris Rentang Harga (Horizontal Inline) */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Banknote className="h-3.5 w-3.5" />
                      <span>Rentang Harga</span>
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PRICE_RANGE_OPTIONS.map((option) => {
                        const isAll = option.value === "all";
                        const isSelected = priceRange === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => handleSelectPriceRange(option.value)}
                            aria-label={option.label}
                            className={cn(
                              "rounded-full border px-3 py-1 text-xs font-semibold transition-all",
                              isSelected
                                ? isAll
                                  ? "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                  : "border-slate-900 bg-slate-900 text-white shadow-xs"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300"
                            )}
                          >
                            {option.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {totalCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsDrawerOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <ShoppingBag className="h-3.5 w-3.5 text-emerald-600" />
                      <span>{totalCount} di Daftar Titipan</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </aside>

          {/* Sentinel untuk mendeteksi saat user sudah scroll melewati area filter */}
          <div ref={filterTriggerAreaRef} aria-hidden="true" className="h-px w-full" />

          {/* Area Kanan: Toolbar Info + Sorting + Grid Produk */}
          <div className="min-w-0 flex-1">
            {/* Baris Info Kategori Aktif & Dropdown Sorting (Desktop & Info Mobile) */}
            <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {activeCategoryLabel}
                </h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  {totalFiltered} produk
                </span>

                {/* Active Filter Pills (Harga / Search) */}
                {activePriceLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    <span>{activePriceLabel}</span>
                    <button
                      type="button"
                      onClick={() => setPriceRange("all")}
                      aria-label="Hapus filter harga"
                      className="rounded-full p-0.5 hover:bg-white/20"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}

                {searchQuery.trim() && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800 ring-1 ring-sky-200">
                    <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Hapus kata kunci"
                      className="rounded-full p-0.5 hover:bg-sky-200/60"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>

              {/* Dropdown Sorting (Desktop) */}
              <div className="hidden shrink-0 items-center gap-2 lg:flex">
                <button
                  type="button"
                  onClick={() => {
                    setOnlyFavorites((prev) => !prev);
                    setVisibleCount(ITEMS_PER_LOAD);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                    onlyFavorites
                      ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-300"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  )}
                >
                  <Heart
                    className={cn("h-3.5 w-3.5", onlyFavorites && "fill-current")}
                  />
                  <span>Favorit ({favoriteIds.length})</span>
                </button>

                <span className="text-xs font-medium text-slate-500">
                  Urutkan:
                </span>
                <div className="relative flex items-center">
                  <ArrowUpDown className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-500" />
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      const val = e.target.value as SortOption;
                      if (val === "random") {
                        setRandomSeed(Math.floor(Math.random() * 1000000) + 1);
                      }
                      setSortBy(val);
                    }}
                    aria-label="Urutkan produk"
                    className="cursor-pointer appearance-none rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-8 pr-8 text-xs font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-white focus:border-slate-900 focus:bg-white focus:outline-none"
                  >
                    <option value="random">Rekomendasi Untuk Kamu</option>
                    <option value="newest">Terbaru – Terlama</option>
                    <option value="oldest">Terlama – Terbaru</option>
                    <option value="price-asc">Harga: Termurah – Termahal</option>
                    <option value="price-desc">Harga: Termahal – Termurah</option>
                    <option value="name-asc">Nama: A – Z</option>
                    <option value="name-desc">Nama: Z – A</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-slate-500" />
                </div>
              </div>
            </div>

            {/* Grid Katalog Produk Responsif (1 kolom mobile, 2 kolom tablet, 3-4 kolom desktop) */}
            {isFiltering ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3 animate-pulse"
                  >
                    <div className="aspect-square w-full rounded-xl bg-slate-200/70" />
                    <div className="mt-3 h-3 w-1/3 rounded bg-slate-200/70" />
                    <div className="mt-2 h-4 w-4/5 rounded bg-slate-200/70" />
                    <div className="mt-3 h-4 w-1/2 rounded bg-slate-200/70" />
                  </div>
                ))}
              </div>
            ) : totalFiltered === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white py-20 px-4 text-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <PackageOpen className="h-7 w-7" />
                </div>
                <h3 className="text-base font-semibold text-slate-900">
                  Produk Tidak Ditemukan
                </h3>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  Tidak ada produk yang cocok dengan kata kunci atau kombinasi filter yang Anda pilih.
                </p>
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Semua Filter</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                  {visibleProducts.map((product, idx) => {
                    const coverUrl = getCoverImage(product);
                    const categoryName =
                      getCategoryPathLabel(
                        categories,
                        product.category_id,
                        product.categories?.name
                      ) || "Koleksi Umum";

                    const isCardHighlighted = highlightedSlug === product.slug;
                    const variantSummary = getVariantPriceSummary(
                      product.variants,
                      Number(product.price)
                    );
                    const variantSwatches = getCatalogVariantSwatches(
                      product.variants
                    );
                    const previewVariantId =
                      selectedVariantByProductId[product.id] ?? "";
                    const previewVariant = previewVariantId
                      ? (product.variants || []).find(
                          (v) => v.id === previewVariantId
                        ) ?? null
                      : null;
                    const previewSwatch = previewVariant
                      ? variantSwatches.find(
                          (s) => s.id === previewVariant.id
                        ) ?? null
                      : null;
                    const displayedCoverUrl =
                      previewSwatch?.imageUrl ||
                      coverUrl ||
                      variantSwatches[0]?.imageUrl ||
                      null;
                    const displayedPrice = previewVariant
                      ? Number(previewVariant.price)
                      : Number(product.price);
                    const detailHref = previewVariant
                      ? `/product/${product.slug}?variant=${encodeURIComponent(
                          previewVariant.id
                        )}`
                      : `/product/${product.slug}`;
                    const inCart = previewVariant
                      ? isInCart(product.id, previewVariant.id)
                      : isInCart(product.id);

                    return (
                      <article
                        key={product.id}
                        id={`product-${product.slug}`}
                        className={cn(
                          "group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-2xs transition-all duration-300 hover:-translate-y-1.5 hover:border-slate-300 hover:shadow-xl hover:shadow-slate-900/5",
                          isCardHighlighted
                            ? "border-sky-500 ring-4 ring-sky-500/25 shadow-md"
                            : "border-slate-200/80"
                        )}
                      >
                        {/* Gambar Cover (Aspect Square - bersih tanpa badge overlay agar tidak menutupi logo) */}
                        <Link
                          href={detailHref}
                          onClick={() => handleProductClick(product.slug)}
                          className="relative aspect-square w-full overflow-hidden bg-slate-100"
                        >
                          {displayedCoverUrl ? (
                            <Image
                              src={displayedCoverUrl}
                              alt={
                                previewVariant
                                  ? `${product.name} - ${previewVariant.name}`
                                  : product.name
                              }
                              fill
                              priority={idx < 4}
                              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                              className="object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                              Tanpa Foto
                            </div>
                          )}
                        </Link>

                        {/* Body Card */}
                        <div className="flex flex-1 flex-col justify-between p-3 sm:p-5">
                          <div>
                            {/* Tag Kategori & Wishlist */}
                            <div className="mb-1.5 flex items-center justify-between gap-1.5 sm:mb-2 sm:gap-2">
                              <span className="inline-flex min-w-0 truncate items-center rounded-md bg-slate-100/90 px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200/70 sm:px-2.5 sm:py-1 sm:text-[11px]">
                                {categoryName}
                              </span>
                              <div className="shrink-0">
                                <WishlistButton productId={product.id} />
                              </div>
                            </div>

                            <Link
                              href={detailHref}
                              onClick={() => handleProductClick(product.slug)}
                            >
                              <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-slate-700 sm:text-[15px]">
                                {product.name}
                              </h3>
                            </Link>
                            {(product.sku || variantSummary.count > 1) && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {(previewVariant?.sku || product.sku) && (
                                  <p className="truncate font-mono text-[10px] font-medium text-slate-500 sm:text-[11px]">
                                    SKU: {previewVariant?.sku || product.sku}
                                  </p>
                                )}
                                {variantSummary.count > 1 && (
                                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                    {variantSummary.count} varian
                                  </span>
                                )}
                              </div>
                            )}
                            <p className="mt-1.5 text-sm font-extrabold tracking-tight text-slate-900 sm:mt-2 sm:text-lg">
                              {!previewVariant && variantSummary.hasRange && (
                                <span className="mr-1 text-[11px] font-semibold text-slate-500">
                                  Mulai
                                </span>
                              )}
                              {formatIDR(displayedPrice)}
                            </p>

                            {/* Thumbnail Foto Varian (klik untuk preview foto varian di katalog) */}
                            {variantSwatches.length > 1 && (
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {coverUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedVariantByProductId((prev) => {
                                        const next = { ...prev };
                                        delete next[product.id];
                                        return next;
                                      })
                                    }
                                    title="Foto utama produk"
                                    aria-label="Foto utama produk"
                                    className={cn(
                                      "h-6 w-6 shrink-0 overflow-hidden rounded-md border transition",
                                      !previewVariant
                                        ? "border-slate-900 ring-2 ring-slate-900/20"
                                        : "border-slate-200 opacity-75 hover:opacity-100"
                                    )}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={coverUrl}
                                      alt={product.name}
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                )}
                                {variantSwatches.slice(0, 4).map((swatch) => {
                                  const isSelected =
                                    previewVariant?.id === swatch.id;
                                  return (
                                    <button
                                      key={swatch.id}
                                      type="button"
                                      onClick={() =>
                                        setSelectedVariantByProductId(
                                          (prev) => ({
                                            ...prev,
                                            [product.id]: swatch.id,
                                          })
                                        )
                                      }
                                      title={swatch.name}
                                      aria-label={`Pilih varian ${swatch.name}`}
                                      className={cn(
                                        "h-6 w-6 shrink-0 overflow-hidden rounded-md border transition",
                                        isSelected
                                          ? "border-slate-900 ring-2 ring-slate-900/20"
                                          : "border-slate-200 opacity-75 hover:opacity-100"
                                      )}
                                    >
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={swatch.imageUrl}
                                        alt={swatch.name}
                                        className="h-full w-full object-cover"
                                      />
                                    </button>
                                  );
                                })}
                                {variantSwatches.length > 4 && (
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    +{variantSwatches.length - 4}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Tombol Aksi: + Titip & Detail */}
                          <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:mt-4 sm:gap-2 sm:pt-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (inCart) {
                                  setIsDrawerOpen(true);
                                } else {
                                  addItem({
                                    id: product.id,
                                    slug: product.slug,
                                    name: product.name,
                                    sku: previewVariant?.sku || product.sku,
                                    variantId: previewVariant?.id ?? null,
                                    variantName: previewVariant?.name ?? null,
                                    price: previewVariant
                                      ? Number(previewVariant.price)
                                      : Number(product.price),
                                    coverUrl: displayedCoverUrl,
                                    categoryName,
                                  });
                                }
                              }}
                              className={cn(
                                "flex flex-1 items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all active:scale-95 sm:gap-1.5 sm:px-3 sm:py-2.5 sm:text-xs",
                                inCart
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100"
                                  : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                              )}
                              title={
                                inCart
                                  ? "Sudah di daftar titipan (klik untuk buka)"
                                  : "Tambahkan ke daftar titipan"
                              }
                            >
                              {inCart ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Dititip</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3.5 w-3.5 text-slate-600" />
                                  <span>Titip</span>
                                </>
                              )}
                            </button>

                            <Link
                              href={detailHref}
                              onClick={() => handleProductClick(product.slug)}
                              className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 px-2 py-2 text-[11px] font-semibold text-white transition hover:bg-slate-800 sm:px-3 sm:py-2.5 sm:text-xs"
                            >
                              <span>Detail</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Sentinel Infinite Scroll & Indikator Jumlah Produk */}
                <div
                  ref={loadMoreSentinelRef}
                  className="mt-10 flex flex-col items-center justify-center gap-3.5"
                >
                  <p className="text-xs font-medium text-slate-500">
                    Menampilkan{" "}
                    <span className="font-bold text-slate-900">
                      {visibleProducts.length}
                    </span>{" "}
                    dari{" "}
                    <span className="font-bold text-slate-900">
                      {displayTotal}
                    </span>{" "}
                    produk
                  </p>

                  {/* Progress Bar Visual */}
                  <div className="h-1.5 w-48 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-slate-900 transition-all duration-300"
                      style={{
                        width: `${
                          displayTotal > 0
                            ? Math.min(
                                100,
                                Math.round(
                                  (visibleProducts.length / displayTotal) * 100
                                )
                              )
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                  {hasMore ? (
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={isLoadingMore}
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      {isLoadingMore ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Memuat produk...</span>
                        </>
                      ) : (
                        <span>Muat Produk Lainnya</span>
                      )}
                    </button>
                  ) : (
                    displayTotal > ITEMS_PER_LOAD && (
                      <div className="flex flex-col items-center gap-2.5 pt-1">
                        <span className="text-xs font-medium text-slate-400">
                          Semua {displayTotal} produk telah ditampilkan
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            window.scrollTo({ top: 0, behavior: "smooth" })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                          <span>Kembali ke Atas</span>
                        </button>
                      </div>
                    )
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <RecentlyViewedSection />
      </main>

      {/* Tombol Filter Cepat Mengambang saat sudah scroll ke bawah */}
      {showStickyFilterBtn && !isMobileFilterOpen && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex justify-center px-4">
          <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 p-1.5 shadow-lg shadow-slate-900/10 backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 active:scale-95"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filter</span>
              {activeMobileFilterCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-white/20 px-1 text-[10px] font-bold text-white tabular-nums">
                  {activeMobileFilterCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              aria-label="Kembali ke atas"
              className="inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300"
            >
              <ChevronUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Atas</span>
            </button>
          </div>
        </div>
      )}

      {/* Drawer Modal Filter untuk Mobile & Desktop (saat dibuka dari tombol sticky/floating) */}
      {isMobileFilterOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            onClick={() => setIsMobileFilterOpen(false)}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity animate-in fade-in"
          />
          <div className="fixed inset-y-0 left-0 flex max-w-full pr-10">
            <div className="flex h-full w-screen max-w-xs flex-col justify-between bg-white shadow-2xl animate-in slide-in-from-left duration-300">
              {/* Header Drawer */}
              <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white shadow-2xs">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </span>
                  <span>Filter Katalog</span>
                  {activeMobileFilterCount > 0 && (
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {activeMobileFilterCount}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Konten Filter */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
                {renderFilterSections(true)}
              </div>

              {/* Footer Drawer */}
              <div className="flex items-center gap-2.5 border-t border-slate-100 bg-white p-4">
                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClearFilters();
                      setIsMobileFilterOpen(false);
                    }}
                    className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="flex-[1.5] rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-2xs hover:bg-slate-800"
                >
                  Lihat {isFiltering ? "..." : displayTotal} Produk
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="mt-16 border-t border-slate-200/80 bg-white py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 border-b border-slate-100 pb-8 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-2xs ring-1 ring-slate-200/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/flypick-logo.png"
                  alt={storeName}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  {storeName}
                </p>
                <p className="text-xs text-slate-500">
                  Katalog Jastip Terkurasi &amp; Pemesanan Mudah via WhatsApp
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Produk Terverifikasi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4 text-sky-600" />
                Konsultasi Cepat via WA
              </span>
              <Link
                href="/tnc"
                className="font-semibold text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
              >
                Syarat &amp; Ketentuan
              </Link>
              <Link
                href="/"
                className="font-semibold text-slate-700 underline-offset-4 hover:text-slate-900 hover:underline"
              >
                Tentang Kami
              </Link>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center justify-between gap-3 text-xs text-slate-400 sm:flex-row">
            <p>
              &copy; {new Date().getFullYear()} {storeName}. Seluruh hak cipta
              dilindungi.
            </p>
            <p>Terima kasih telah berbelanja bersama kami.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
