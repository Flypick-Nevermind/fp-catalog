"use client";

import {
  ADMIN_LAST_EDITED_ID_KEY,
  ADMIN_TABLE_STATE_KEY,
} from "@/constants/storage";

export { ADMIN_LAST_EDITED_ID_KEY, ADMIN_TABLE_STATE_KEY };

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import {
  Edit3,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Loader2,
  Package,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Copy,
  CheckCircle2,
  FileEdit,
  Plus,
  FolderInput,
  CheckSquare,
  FileSpreadsheet,
  Filter,
  Layers,
} from "lucide-react";
import { Category, PriceRule, Product, ProductClass } from "@/types/database";
import {
  listAdminProductsAction,
  listAdminProductsPagedAction,
  deleteProductAction,
  toggleProductStatusAction,
  duplicateProductAction,
  bulkUpdateProductStatusAction,
  bulkUpdateProductCategoryAction,
  bulkUpdateProductClassAction,
  bulkDeleteProductsAction,
} from "@/app/actions/product";
import AdminExcelMenu from "@/components/molecules/AdminExcelMenu";
import CategorySelectOptions from "@/components/atoms/CategorySelectOptions";
import {
  getCategoryPathLabel,
  getChildCategories,
} from "@/lib/category-utils";
import { filterAdminProducts } from "@/lib/admin-product-utils";
import {
  buildActiveRulesByClassMap,
  resolveProductMarkupPrice,
} from "@/lib/price-rules-utils";
import { downloadProductsExcel } from "@/lib/excel";
import { formatIDR, cn } from "@/lib/utils";

type StatusFilter = "all" | "published" | "draft";

interface SavedTableState {
  currentPage: number;
  pageSize: number;
  statusFilter: StatusFilter;
  categoryFilter?: string;
  classFilter?: string;
  searchQuery: string;
}

interface AdminProductTableProps {
  products: Product[];
  categories?: Category[];
  priceRules?: PriceRule[];
  productClasses?: ProductClass[];
  totalProductsCount?: number;
  publishedProductsCount?: number;
  draftProductsCount?: number;
}

export default function AdminProductTable({
  products,
  categories = [],
  priceRules = [],
  productClasses = [],
  totalProductsCount,
  publishedProductsCount,
  draftProductsCount,
}: AdminProductTableProps) {
  const router = useRouter();
  const [pageProducts, setPageProducts] = useState<Product[]>(products);
  const [serverTotalItems, setServerTotalItems] = useState<number>(
    totalProductsCount ?? products.length
  );
  const [isLoadingPage, setIsLoadingPage] = useState(false);
  const isFirstPageFetchRef = useRef(true);
  const requestIdRef = useRef(0);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [confirmDeleteProduct, setConfirmDeleteProduct] =
    useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State Loading untuk Quick Toggle Status & Duplicate per Produk
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  // State Bulk Actions (Centang Banyak Produk Sekaligus)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedProductsMap, setSelectedProductsMap] = useState<
    Record<string, Product>
  >({});
  const [bulkCategoryId, setBulkCategoryId] = useState<string>("");
  const [bulkClassId, setBulkClassId] = useState<string>("");
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  // State Filter Status, Kategori, Pencarian & Pagination (default statis agar cocok dengan SSR; dipulihkan di useEffect)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isStateRestored, setIsStateRestored] = useState<boolean>(false);

  const [highlightedProductId, setHighlightedProductId] = useState<
    string | null
  >(null);

  const classesByIdMap = useMemo(
    () => new Map(productClasses.map((pc) => [pc.id, pc])),
    [productClasses]
  );

  const rulesByClassMap = useMemo(
    () => buildActiveRulesByClassMap(priceRules),
    [priceRules]
  );

  // Pulihkan state filter & pagination dari sessionStorage setelah hydration selesai
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(ADMIN_TABLE_STATE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SavedTableState>;
        if (
          parsed.statusFilter === "all" ||
          parsed.statusFilter === "published" ||
          parsed.statusFilter === "draft"
        ) {
          setStatusFilter(parsed.statusFilter);
        }
        if (typeof parsed.categoryFilter === "string" && parsed.categoryFilter) {
          setCategoryFilter(parsed.categoryFilter);
        }
        if (typeof parsed.classFilter === "string" && parsed.classFilter) {
          setClassFilter(parsed.classFilter);
        }
        if (typeof parsed.searchQuery === "string") {
          setSearchQuery(parsed.searchQuery);
        }
        if (parsed.pageSize && [10, 20, 50].includes(parsed.pageSize)) {
          setPageSize(parsed.pageSize);
        }
        if (parsed.currentPage && parsed.currentPage >= 1) {
          setCurrentPage(parsed.currentPage);
        }
      }
    } catch {
      // ignore
    } finally {
      setIsStateRestored(true);
    }
  }, []);

  // Simpan perubahan state halaman/filter ke sessionStorage setiap kali berubah (setelah state awal dipulihkan)
  useEffect(() => {
    if (!isStateRestored) return;
    try {
      const stateToSave: SavedTableState = {
        currentPage,
        pageSize,
        statusFilter,
        categoryFilter,
        classFilter,
        searchQuery,
      };
      sessionStorage.setItem(
        ADMIN_TABLE_STATE_KEY,
        JSON.stringify(stateToSave)
      );
    } catch {
      // ignore
    }
  }, [
    isStateRestored,
    currentPage,
    pageSize,
    statusFilter,
    categoryFilter,
    classFilter,
    searchQuery,
  ]);

  // Reset filter kategori jika kategori yang dipilih sudah dihapus
  useEffect(() => {
    if (
      categoryFilter !== "all" &&
      categoryFilter !== "uncategorized" &&
      categories.length > 0 &&
      !categories.some((c) => c.id === categoryFilter)
    ) {
      setCategoryFilter("all");
    }
  }, [categoryFilter, categories]);

  // Reset filter class jika class yang dipilih sudah dihapus
  useEffect(() => {
    if (
      classFilter !== "all" &&
      classFilter !== "unclassified" &&
      productClasses.length > 0 &&
      !productClasses.some((pc) => pc.id === classFilter)
    ) {
      setClassFilter("all");
    }
  }, [classFilter, productClasses]);

  const totalProducts = totalProductsCount ?? serverTotalItems;
  const publishedCount =
    publishedProductsCount ??
    pageProducts.filter((p) => p.status === "published").length;
  const draftCount =
    draftProductsCount ??
    pageProducts.filter((p) => p.status === "draft").length;

  const fetchCurrentPage = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setIsLoadingPage(true);
    try {
      const hasSubcategories =
        categoryFilter !== "all" &&
        categoryFilter !== "uncategorized" &&
        getChildCategories(categories, categoryFilter).length > 0;

      if (
        categoryFilter === "uncategorized" ||
        hasSubcategories ||
        classFilter !== "all"
      ) {
        const allRes = await listAdminProductsAction(categories);
        if (reqId !== requestIdRef.current) return;
        if (!allRes.success || !allRes.data) {
          toast.error(allRes.error || "Gagal memuat produk untuk filter aktif.");
          return;
        }
        const filteredList = filterAdminProducts(allRes.data, categories, {
          statusFilter,
          categoryFilter,
          classFilter,
          searchQuery,
        });
        const offset = (currentPage - 1) * pageSize;
        setPageProducts(filteredList.slice(offset, offset + pageSize));
        setServerTotalItems(filteredList.length);
        return;
      }

      const res = await listAdminProductsPagedAction({
        page: currentPage,
        perPage: pageSize,
        status: statusFilter === "all" ? undefined : statusFilter,
        categoryId: categoryFilter !== "all" ? categoryFilter : undefined,
        q: searchQuery.trim() || undefined,
        categories,
      });
      if (reqId !== requestIdRef.current) return;
      if (res.success && res.data) {
        setPageProducts(res.data.items);
        setServerTotalItems(res.data.total);
      } else {
        toast.error(res.error || "Gagal memuat daftar produk.");
      }
    } catch {
      if (reqId !== requestIdRef.current) return;
      toast.error("Gagal terhubung ke server produk.");
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoadingPage(false);
      }
    }
  }, [
    currentPage,
    pageSize,
    statusFilter,
    categoryFilter,
    classFilter,
    searchQuery,
    categories,
  ]);

  useEffect(() => {
    if (!isStateRestored) return;
    if (isFirstPageFetchRef.current) {
      isFirstPageFetchRef.current = false;
      if (
        currentPage === 1 &&
        pageSize === 10 &&
        statusFilter === "all" &&
        categoryFilter === "all" &&
        classFilter === "all" &&
        !searchQuery.trim()
      ) {
        return;
      }
    }

    const delay = searchQuery.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      fetchCurrentPage();
    }, delay);

    return () => clearTimeout(timer);
  }, [
    isStateRestored,
    currentPage,
    pageSize,
    statusFilter,
    categoryFilter,
    classFilter,
    searchQuery,
    fetchCurrentPage,
  ]);

  useEffect(() => {
    if (
      currentPage === 1 &&
      pageSize === 10 &&
      statusFilter === "all" &&
      categoryFilter === "all" &&
      classFilter === "all" &&
      !searchQuery.trim()
    ) {
      setPageProducts(products);
      if (typeof totalProductsCount === "number") {
        setServerTotalItems(totalProductsCount);
      }
    }
  }, [
    products,
    totalProductsCount,
    currentPage,
    pageSize,
    statusFilter,
    categoryFilter,
    classFilter,
    searchQuery,
  ]);

  // Hitung jumlah produk langsung per kategori untuk opsi dropdown
  const directCategoryCounts = useMemo(() => {
    const directCounts: Record<string, number> = {};
    pageProducts.forEach((p) => {
      if (p.category_id) {
        directCounts[p.category_id] = (directCounts[p.category_id] || 0) + 1;
      }
    });
    return directCounts;
  }, [pageProducts]);

  const selectedCategoryLabel = useMemo(() => {
    if (categoryFilter === "all") return null;
    if (categoryFilter === "uncategorized") return "Tanpa Kategori";
    return getCategoryPathLabel(categories, categoryFilter, "Kategori");
  }, [categoryFilter, categories]);

  const selectedClassLabel = useMemo(() => {
    if (classFilter === "all") return null;
    if (classFilter === "unclassified") return "Tanpa Class";
    return classesByIdMap.get(classFilter)?.name ?? "Class";
  }, [classFilter, classesByIdMap]);

  // Hitung total halaman berdasarkan total dari backend (per-page)
  const totalItems = serverTotalItems;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  // Jika baru selesai Edit Produk tertentu, sorot produk tersebut
  useEffect(() => {
    if (!isStateRestored) return;
    const editedId = sessionStorage.getItem(ADMIN_LAST_EDITED_ID_KEY);
    if (!editedId) return;

    sessionStorage.removeItem(ADMIN_LAST_EDITED_ID_KEY);
    setHighlightedProductId(editedId);

    const timer = setTimeout(() => {
      setHighlightedProductId(null);
    }, 4000);

    return () => clearTimeout(timer);
  }, [isStateRestored]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Pastikan currentPage tetap valid saat filter atau jumlah produk berkurang
  useEffect(() => {
    if (!isStateRestored) return;
    if (totalItems > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [isStateRestored, currentPage, totalPages, totalItems]);

  const startIndex = (currentPage - 1) * pageSize;
  const paginatedProducts = pageProducts;

  const handleSelectStatusCard = (target: StatusFilter) => {
    const nextStatus: StatusFilter =
      target !== "all" && statusFilter === target ? "all" : target;
    if (nextStatus === statusFilter) {
      setCurrentPage(1);
      return;
    }
    setPageProducts([]);
    setIsLoadingPage(true);
    setStatusFilter(nextStatus);
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, nextPage));
    if (clamped === currentPage) return;
    setPageProducts([]);
    setIsLoadingPage(true);
    setCurrentPage(clamped);
  };

  const handleSearchChange = (nextQuery: string) => {
    if (nextQuery === searchQuery) return;
    setPageProducts([]);
    setIsLoadingPage(true);
    setSearchQuery(nextQuery);
    setCurrentPage(1);
  };

  const handleCategoryChange = (nextCategory: string) => {
    if (nextCategory === categoryFilter) return;
    setPageProducts([]);
    setIsLoadingPage(true);
    setCategoryFilter(nextCategory);
    setCurrentPage(1);
  };

  const handleClassFilterChange = (nextClass: string) => {
    if (nextClass === classFilter) return;
    setPageProducts([]);
    setIsLoadingPage(true);
    setClassFilter(nextClass);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (nextSize: number) => {
    if (nextSize === pageSize) return;
    setPageProducts([]);
    setIsLoadingPage(true);
    setPageSize(nextSize);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setPageProducts([]);
    setIsLoadingPage(true);
    setStatusFilter("all");
    setCategoryFilter("all");
    setClassFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  const getCoverImage = (product: Product): string | null => {
    const imgs = product.product_images;
    if (!imgs || imgs.length === 0) return null;
    const primary = imgs.find((i) => i.is_primary);
    if (primary) return primary.image_url;
    return imgs[0]?.image_url || null;
  };

  const applyOptimisticStatus = (
    targetIds: Set<string>,
    nextStatus: "published" | "draft"
  ) => {
    const prevProducts = pageProducts;
    const prevTotal = serverTotalItems;
    const shouldFilterOut =
      statusFilter !== "all" && nextStatus !== statusFilter;

    setPageProducts((curr) =>
      shouldFilterOut
        ? curr.filter((p) => !targetIds.has(p.id))
        : curr.map((p) =>
            targetIds.has(p.id) ? { ...p, status: nextStatus } : p
          )
    );
    if (shouldFilterOut) {
      setServerTotalItems((curr) => Math.max(0, curr - targetIds.size));
    }

    return () => {
      setPageProducts(prevProducts);
      setServerTotalItems(prevTotal);
    };
  };

  const refreshAfterMutation = () => {
    const isDefaultPageOne =
      currentPage === 1 &&
      pageSize === 10 &&
      statusFilter === "all" &&
      categoryFilter === "all" &&
      classFilter === "all" &&
      !searchQuery.trim();
    if (!isDefaultPageOne) {
      void fetchCurrentPage();
    }
    router.refresh();
  };

  const handleQuickToggleStatus = async (product: Product) => {
    if (togglingId) return;
    const nextStatus =
      product.status === "published" ? "draft" : "published";
    const rollback = applyOptimisticStatus(new Set([product.id]), nextStatus);

    setTogglingId(product.id);
    try {
      const res = await toggleProductStatusAction(product.id, nextStatus);

      if (!res.success) {
        rollback();
        toast.error(res.error || "Gagal mengubah status produk.");
        return;
      }
      setSelectedProductsMap((prev) =>
        prev[product.id]
          ? { ...prev, [product.id]: { ...prev[product.id], status: nextStatus } }
          : prev
      );
      toast.success(
        `Status "${product.name}" diubah menjadi ${
          nextStatus === "published" ? "Published" : "Draft"
        }.`
      );
      refreshAfterMutation();
    } catch {
      rollback();
      toast.error("Gagal terhubung ke server.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDuplicateProduct = async (product: Product) => {
    if (duplicatingId) return;
    setDuplicatingId(product.id);
    try {
      const res = await duplicateProductAction(product.id);

      if (!res.success) {
        toast.error(res.error || "Gagal menduplikasi produk.");
        return;
      }
      toast.success(`Produk "${product.name}" berhasil diduplikasi.`);
      refreshAfterMutation();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteProduct || isDeleting) return;
    const targetId = confirmDeleteProduct.id;
    const targetName = confirmDeleteProduct.name;
    setIsDeleting(true);
    try {
      const res = await deleteProductAction(targetId);

      if (!res.success) {
        toast.error(res.error || "Gagal menghapus produk.");
        return;
      }

      setSelectedIds((prev) => prev.filter((id) => id !== targetId));
      setSelectedProductsMap((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setConfirmDeleteProduct(null);
      toast.success(`Produk "${targetName}" berhasil dihapus.`);
      refreshAfterMutation();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Sinkronkan data produk terbaru ke cache produk yang sedang dicentang
  useEffect(() => {
    if (pageProducts.length === 0) return;
    setSelectedProductsMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const p of pageProducts) {
        if (p.id in next) {
          next[p.id] = p;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [pageProducts]);

  const selectedProducts = useMemo(
    () =>
      selectedIds
        .map((id) => selectedProductsMap[id])
        .filter((p): p is Product => Boolean(p)),
    [selectedIds, selectedProductsMap]
  );

  const currentPageIds = useMemo(
    () => paginatedProducts.map((p) => p.id),
    [paginatedProducts]
  );

  const isAllCurrentPageSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedIds.includes(id));

  const isSomeCurrentPageSelected =
    currentPageIds.some((id) => selectedIds.includes(id)) &&
    !isAllCurrentPageSelected;

  const handleToggleSelectRow = (product: Product) => {
    const isAlreadySelected = selectedIds.includes(product.id);
    if (isAlreadySelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== product.id));
      setSelectedProductsMap((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
    } else {
      setSelectedIds((prev) => [...prev, product.id]);
      setSelectedProductsMap((prev) => ({ ...prev, [product.id]: product }));
    }
  };

  const handleToggleSelectCurrentPage = () => {
    if (isAllCurrentPageSelected) {
      const pageIdSet = new Set(currentPageIds);
      setSelectedIds((prev) => prev.filter((id) => !pageIdSet.has(id)));
      setSelectedProductsMap((prev) => {
        const next = { ...prev };
        for (const id of currentPageIds) {
          delete next[id];
        }
        return next;
      });
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...currentPageIds])));
      setSelectedProductsMap((prev) => {
        const next = { ...prev };
        for (const p of paginatedProducts) {
          next[p.id] = p;
        }
        return next;
      });
    }
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
    setSelectedProductsMap({});
  };

  const showNotice = (msg: string) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setBulkNotice(msg);
    noticeTimerRef.current = setTimeout(() => {
      setBulkNotice((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const handleBulkStatusChange = async (newStatus: "published" | "draft") => {
    if (selectedIds.length === 0 || isBulkProcessing) return;
    const targetIds = [...selectedIds];
    const prevSelectedMap = { ...selectedProductsMap };
    const rollback = applyOptimisticStatus(new Set(targetIds), newStatus);
    handleClearSelection();
    setIsBulkProcessing(true);

    try {
      const res = await bulkUpdateProductStatusAction(targetIds, newStatus);

      if (!res.success) {
        rollback();
        setSelectedIds(targetIds);
        setSelectedProductsMap(prevSelectedMap);
        toast.error(res.error || "Gagal mengubah status produk secara massal.");
        return;
      }

      const msg = `Berhasil mengubah ${
        res.data?.updatedCount || targetIds.length
      } produk menjadi ${newStatus === "published" ? "Published" : "Draft"}.`;
      toast.success(msg);
      showNotice(msg);
      refreshAfterMutation();
    } catch {
      rollback();
      setSelectedIds(targetIds);
      setSelectedProductsMap(prevSelectedMap);
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleBulkMoveCategory = async () => {
    if (selectedIds.length === 0 || !bulkCategoryId || isBulkProcessing) return;
    const targetCategoryId =
      bulkCategoryId === "__NONE__" ? null : bulkCategoryId;
    const categoryName =
      bulkCategoryId === "__NONE__"
        ? "Tanpa Kategori"
        : categories.find((c) => c.id === bulkCategoryId)?.name || "Kategori baru";

    setIsBulkProcessing(true);
    try {
      const res = await bulkUpdateProductCategoryAction(
        selectedIds,
        targetCategoryId
      );

      if (!res.success) {
        toast.error(res.error || "Gagal memindahkan kategori produk secara massal.");
        return;
      }

      const msg = `Berhasil memindahkan ${
        res.data?.updatedCount || selectedIds.length
      } produk ke "${categoryName}".`;
      toast.success(msg);
      showNotice(msg);
      setBulkCategoryId("");
      handleClearSelection();
      refreshAfterMutation();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleBulkAssignClass = async () => {
    if (selectedIds.length === 0 || !bulkClassId || isBulkProcessing) return;
    const targetClassId = bulkClassId === "__NONE__" ? null : bulkClassId;
    const className =
      bulkClassId === "__NONE__"
        ? "Tanpa Class"
        : classesByIdMap.get(bulkClassId)?.name || "Class baru";

    setIsBulkProcessing(true);
    try {
      const res = await bulkUpdateProductClassAction(selectedIds, targetClassId);

      if (!res.success) {
        toast.error(
          res.error || "Gagal mengubah klasifikasi produk secara massal."
        );
        return;
      }

      const idSet = new Set(selectedIds);
      setPageProducts((prev) =>
        prev.map((p) =>
          idSet.has(p.id)
            ? {
                ...p,
                class_id: targetClassId,
                class_name: targetClassId ? className : null,
                display_price: null,
              }
            : p
        )
      );

      const msg = `Berhasil menetapkan ${
        res.data?.updatedCount || selectedIds.length
      } produk ke klasifikasi "${className}".`;
      toast.success(msg);
      showNotice(msg);
      setBulkClassId("");
      handleClearSelection();
      refreshAfterMutation();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (selectedIds.length === 0 || isBulkProcessing) return;
    setIsBulkProcessing(true);
    try {
      const res = await bulkDeleteProductsAction(selectedIds);

      if (!res.success) {
        toast.error(res.error || "Gagal menghapus produk secara massal.");
        return;
      }

      const msg = `Berhasil menghapus ${
        res.data?.deletedCount || selectedIds.length
      } produk secara permanen.`;
      toast.success(msg);
      showNotice(msg);
      setShowBulkDeleteConfirm(false);
      handleClearSelection();
      refreshAfterMutation();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsBulkProcessing(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* 3 Card Ringkasan Statistik Produk (Dapat Diklik untuk Filter) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Card 1: Total Produk */}
        <button
          type="button"
          onClick={() => handleSelectStatusCard("all")}
          className={cn(
            "flex w-full items-center justify-between rounded-2xl border bg-white p-6 text-left transition-all",
            statusFilter === "all"
              ? "border-slate-900 ring-2 ring-slate-900/15 shadow-sm"
              : "border-slate-200 shadow-2xs hover:border-slate-300 hover:bg-slate-50/50"
          )}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Produk
            </p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {totalProducts}
            </p>
            <span className="mt-2 inline-block text-[11px] font-medium text-slate-400">
              {statusFilter === "all"
                ? "Menampilkan semua produk"
                : "Klik untuk tampilkan semua"}
            </span>
          </div>
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-2xl transition",
              statusFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700"
            )}
          >
            <Package className="h-6 w-6" />
          </div>
        </button>

        {/* Card 2: Produk Aktif (Published) */}
        <button
          type="button"
          onClick={() => handleSelectStatusCard("published")}
          className={cn(
            "flex w-full items-center justify-between rounded-2xl border bg-white p-6 text-left transition-all",
            statusFilter === "published"
              ? "border-emerald-600 ring-2 ring-emerald-600/20 shadow-sm"
              : "border-slate-200 shadow-2xs hover:border-emerald-300 hover:bg-emerald-50/20"
          )}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Produk Aktif (Published)
            </p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {publishedCount}
            </p>
            <span className="mt-2 inline-block text-[11px] font-medium text-emerald-600/80">
              {statusFilter === "published"
                ? "Sedang difilter (Klik untuk reset)"
                : "Klik untuk lihat produk aktif"}
            </span>
          </div>
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-2xl transition",
              statusFilter === "published"
                ? "bg-emerald-600 text-white"
                : "bg-emerald-50 text-emerald-600"
            )}
          >
            <CheckCircle2 className="h-6 w-6" />
          </div>
        </button>

        {/* Card 3: Produk Draft */}
        <button
          type="button"
          onClick={() => handleSelectStatusCard("draft")}
          className={cn(
            "flex w-full items-center justify-between rounded-2xl border bg-white p-6 text-left transition-all",
            statusFilter === "draft"
              ? "border-amber-500 ring-2 ring-amber-500/20 shadow-sm"
              : "border-slate-200 shadow-2xs hover:border-amber-300 hover:bg-amber-50/20"
          )}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
              Produk Draft
            </p>
            <p className="mt-2 text-3xl font-extrabold text-slate-900">
              {draftCount}
            </p>
            <span className="mt-2 inline-block text-[11px] font-medium text-amber-600/80">
              {statusFilter === "draft"
                ? "Sedang difilter (Klik untuk reset)"
                : "Klik untuk lihat produk draft"}
            </span>
          </div>
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-2xl transition",
              statusFilter === "draft"
                ? "bg-amber-500 text-white"
                : "bg-amber-50 text-amber-600"
            )}
          >
            <FileEdit className="h-6 w-6" />
          </div>
        </button>
      </div>

      {/* Header Daftar Produk + CTA Kelola Kategori & Tambah Produk */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-900">Daftar Produk</h2>
            {statusFilter !== "all" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
                  statusFilter === "published"
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-800"
                )}
              >
                Status: {statusFilter === "published" ? "Published" : "Draft"}
                <button
                  type="button"
                  onClick={() => handleSelectStatusCard("all")}
                  className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                  title="Hapus filter status"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedCategoryLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                Kategori: {selectedCategoryLabel}
                <button
                  type="button"
                  onClick={() => handleCategoryChange("all")}
                  className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                  title="Hapus filter kategori"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedClassLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                Class: {selectedClassLabel}
                <button
                  type="button"
                  onClick={() => handleClassFilterChange("all")}
                  className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                  title="Hapus filter class"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Kelola informasi produk, klik badge status untuk ubah cepat, atau
            duplikat produk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminExcelMenu
            allProducts={products}
            totalProductsCount={totalProducts}
            filteredTotalCount={totalItems}
            selectedProducts={selectedProducts}
            categories={categories}
            productClasses={productClasses}
            priceRules={priceRules}
            isFiltered={
              statusFilter !== "all" ||
              categoryFilter !== "all" ||
              classFilter !== "all" ||
              Boolean(searchQuery.trim())
            }
            activeFilters={{
              statusFilter,
              categoryFilter,
              classFilter,
              searchQuery,
            }}
          />
          <Link
            href="/admin/products/new"
            prefetch={false}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Produk</span>
          </Link>
        </div>
      </div>

      {/* Tabel Daftar Produk */}
      {totalProducts === 0 && pageProducts.length === 0 && !isLoadingPage ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
            <Package className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Belum Ada Produk
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Mulai tambahkan produk pertama Anda ke katalog melalui tombol Tambah
            Produk di atas.
          </p>
          <Link
            href="/admin/products/new"
            prefetch={false}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            + Tambah Produk Baru
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Notifikasi Sukses Bulk Action */}
          {bulkNotice && (
            <div className="flex items-center justify-between gap-3 border-b border-emerald-200 bg-emerald-50/90 px-6 py-3 text-xs font-medium text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{bulkNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setBulkNotice(null)}
                className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Toolbar Bulk Actions (Muncul saat ada produk yang dicentang) */}
          {selectedIds.length > 0 && (
            <div className="flex flex-col gap-3 border-b border-sky-200 bg-sky-50/90 px-6 py-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-sky-900/60 dark:bg-sky-950/40">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-bold text-white shadow-2xs">
                  <CheckSquare className="h-3.5 w-3.5" />
                  {selectedIds.length} produk dipilih
                </span>

                <button
                  type="button"
                  disabled={isBulkProcessing}
                  onClick={handleClearSelection}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-slate-600 underline decoration-slate-400 underline-offset-2 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:decoration-slate-500 dark:hover:text-white"
                >
                  Batal Pilih
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Bulk Publish */}
                <button
                  type="button"
                  disabled={isBulkProcessing}
                  onClick={() => handleBulkStatusChange("published")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isBulkProcessing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  Jadikan Published
                </button>

                {/* Bulk Draft */}
                <button
                  type="button"
                  disabled={isBulkProcessing}
                  onClick={() => handleBulkStatusChange("draft")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-600 disabled:opacity-50"
                >
                  {isBulkProcessing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileEdit className="h-3.5 w-3.5" />
                  )}
                  Jadikan Draft
                </button>

                {/* Bulk Move Category */}
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
                  <FolderInput className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <select
                    value={bulkCategoryId}
                    disabled={isBulkProcessing}
                    onChange={(e) => setBulkCategoryId(e.target.value)}
                    className="bg-transparent py-0.5 pr-2 text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    <option value="">Pindah ke Kategori...</option>
                    <CategorySelectOptions
                      categories={categories}
                      directCounts={directCategoryCounts}
                      selectedCategoryId={bulkCategoryId}
                    />
                    <option value="__NONE__">— Tanpa Kategori —</option>
                  </select>
                  <button
                    type="button"
                    disabled={!bulkCategoryId || isBulkProcessing}
                    onClick={handleBulkMoveCategory}
                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Pindahkan
                  </button>
                </div>

                {/* Bulk Assign Class */}
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
                  <Layers className="ml-1.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <select
                    value={bulkClassId}
                    disabled={isBulkProcessing}
                    onChange={(e) => setBulkClassId(e.target.value)}
                    className="bg-transparent py-0.5 pr-2 text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    <option value="">Atur Class...</option>
                    {productClasses.map((pc) => (
                      <option key={pc.id} value={pc.id}>
                        {pc.name} ({pc.code})
                      </option>
                    ))}
                    <option value="__NONE__">— Tanpa Class —</option>
                  </select>
                  <button
                    type="button"
                    disabled={!bulkClassId || isBulkProcessing}
                    onClick={handleBulkAssignClass}
                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Terapkan
                  </button>
                </div>

                {/* Bulk Export Excel */}
                <button
                  type="button"
                  disabled={isBulkProcessing || selectedProducts.length === 0}
                  onClick={() => {
                    downloadProductsExcel(selectedProducts, categories, {
                      filenamePrefix: `Produk-Terpilih-${selectedProducts.length}-Flypick-Catalog`,
                      productClasses,
                      priceRules,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 shadow-2xs transition hover:bg-emerald-50 disabled:opacity-50"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  Export Excel ({selectedProducts.length})
                </button>

                {/* Bulk Delete */}
                <button
                  type="button"
                  disabled={isBulkProcessing}
                  onClick={() => setShowBulkDeleteConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-red-700 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus ({selectedIds.length})
                </button>
              </div>
            </div>
          )}

          {/* Toolbar Atas Tabel: Pencarian Cepat, Filter Kategori & Pilihan Jumlah Baris */}
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/50 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center flex-1">
              <div className="relative w-full sm:min-w-[200px] sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Cari nama produk, SKU, atau kategori..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Filter Per Kategori */}
              <div className="relative w-full sm:w-auto sm:min-w-[210px]">
                <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <select
                  value={categoryFilter}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  aria-label="Filter berdasarkan kategori"
                  className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-800 transition hover:border-slate-300 focus:border-slate-900 focus:outline-none"
                >
                  <option value="all">
                    Semua Kategori (
                    {statusFilter === "published"
                      ? publishedCount
                      : statusFilter === "draft"
                      ? draftCount
                      : totalProducts}
                    )
                  </option>
                  <option value="uncategorized">Tanpa Kategori</option>
                  <CategorySelectOptions
                    categories={categories}
                    directCounts={directCategoryCounts}
                    selectedCategoryId={categoryFilter}
                    alwaysShowParentOption
                  />
                </select>
              </div>

              {/* Filter Per Class */}
              <div className="relative w-full sm:w-auto sm:min-w-[190px]">
                <Layers className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <select
                  value={classFilter}
                  onChange={(e) => handleClassFilterChange(e.target.value)}
                  aria-label="Filter berdasarkan class"
                  className="w-full cursor-pointer rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-800 transition hover:border-slate-300 focus:border-slate-900 focus:outline-none"
                >
                  <option value="all">Semua Class</option>
                  <option value="unclassified">Tanpa Class</option>
                  {productClasses.map((pc) => (
                    <option key={pc.id} value={pc.id}>
                      {pc.name} ({pc.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-600">
              {(statusFilter !== "all" ||
                categoryFilter !== "all" ||
                classFilter !== "all" ||
                searchQuery.trim() !== "") && (
                <span className="text-[11px] font-medium text-slate-500">
                  Hasil:{" "}
                  <strong className="text-slate-900">{totalItems}</strong>{" "}
                  produk
                </span>
              )}
              <div className="flex items-center gap-2">
                <span>Tampilkan:</span>
                <select
                  value={pageSize}
                  onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-slate-900 focus:outline-none"
                >
                  <option value={10}>10 baris</option>
                  <option value={20}>20 baris</option>
                  <option value={50}>50 baris</option>
                </select>
              </div>
            </div>
          </div>

          {/* Tabel */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-10 pl-5 pr-2 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isAllCurrentPageSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isSomeCurrentPageSelected;
                      }}
                      onChange={handleToggleSelectCurrentPage}
                      title="Pilih semua produk di halaman ini"
                      className="h-4 w-4 cursor-pointer rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                  </th>
                  <th className="w-10 px-2 py-3.5 text-center">No</th>
                  <th className="min-w-[260px] px-4 py-3.5">Produk</th>
                  <th className="px-4 py-3.5">Kategori</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Harga Base</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Harga Markup</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Status</th>
                  <th className="pl-3 pr-5 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedProducts.length === 0 ? (
                  isLoadingPage ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-6 py-12 text-center text-xs text-slate-500"
                      >
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
                          <span>Memuat data produk...</span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-6 py-10 text-center text-xs text-slate-500"
                      >
                        <div className="flex flex-col items-center gap-2">
                          <span>
                            Tidak ada produk{" "}
                            {statusFilter !== "all"
                              ? `berstatus "${
                                  statusFilter === "published"
                                    ? "Published"
                                    : "Draft"
                                }" `
                              : ""}
                            {selectedCategoryLabel
                              ? `dalam kategori "${selectedCategoryLabel}" `
                              : ""}
                            {selectedClassLabel
                              ? `pada class "${selectedClassLabel}" `
                              : ""}
                            {searchQuery
                              ? `yang cocok dengan pencarian "${searchQuery}".`
                              : "yang sesuai filter saat ini."}
                          </span>
                          {(statusFilter !== "all" ||
                            categoryFilter !== "all" ||
                            classFilter !== "all" ||
                            searchQuery) && (
                            <button
                              type="button"
                              onClick={handleResetFilters}
                              className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Reset Filter
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                ) : (
                  paginatedProducts.map((product, idx) => {
                    const rowNumber = startIndex + idx + 1;
                    const coverUrl = getCoverImage(product);
                    const isToggling = togglingId === product.id;
                    const isDuplicating = duplicatingId === product.id;
                    const isHighlighted = highlightedProductId === product.id;
                    const isSelected = selectedIds.includes(product.id);
                    const markup = resolveProductMarkupPrice(
                      product,
                      rulesByClassMap,
                      classesByIdMap
                    );

                    return (
                      <tr
                        key={product.id}
                        className={cn(
                          "transition-colors duration-300",
                          isSelected
                            ? "bg-sky-50/70 dark:bg-sky-950/35"
                            : isHighlighted
                            ? "bg-sky-50/90 ring-1 ring-inset ring-sky-300 dark:bg-sky-950/50 dark:ring-sky-800"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        )}
                      >
                        <td className="pl-5 pr-2 py-3.5 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectRow(product)}
                            aria-label={`Pilih ${product.name}`}
                            className="h-4 w-4 cursor-pointer rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                          />
                        </td>
                        <td className="px-2 py-3.5 text-center text-xs font-semibold text-slate-500">
                          {rowNumber}
                        </td>

                        <td className="min-w-[260px] max-w-[360px] px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                              {coverUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={coverUrl}
                                  alt={product.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-400">
                                  No Img
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                title={product.name}
                                className="line-clamp-2 font-semibold leading-snug text-slate-900"
                              >
                                {product.name}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                                <span
                                  title={`/${product.slug}`}
                                  className="truncate"
                                >
                                  /{product.slug}
                                </span>
                                {product.sku && (
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    SKU: {product.sku}
                                  </span>
                                )}
                                {product.variants && product.variants.length > 0 && (
                                  <span className="shrink-0 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                                    {product.variants.length} varian
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="max-w-[170px] px-4 py-3.5 text-xs text-slate-600">
                          <div className="line-clamp-2">
                            {getCategoryPathLabel(
                              categories,
                              product.category_id,
                              product.categories?.name
                            ) || (
                              <span className="text-slate-400 italic">
                                Tanpa Kategori
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {formatIDR(Number(product.price))}
                          </div>
                        </td>

                        <td
                          className="px-4 py-3.5 whitespace-nowrap"
                          title={
                            markup.matchedRule
                              ? `Rule: ${markup.matchedRule.name}`
                              : undefined
                          }
                        >
                          {markup.hasClass || markup.source === "backend" ? (
                            <div>
                              <div
                                className={cn(
                                  "font-semibold",
                                  markup.delta > 0
                                    ? "text-emerald-700 dark:text-emerald-400"
                                    : "text-slate-900 dark:text-slate-100"
                                )}
                              >
                                {formatIDR(markup.displayPrice)}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                {markup.delta !== 0 ? (
                                  <>
                                    {markup.delta > 0
                                      ? `+${formatIDR(markup.delta)}`
                                      : formatIDR(markup.delta)}
                                    {markup.className
                                      ? ` · ${markup.className}`
                                      : ""}
                                  </>
                                ) : (
                                  <>
                                    {markup.className
                                      ? `${markup.className} · `
                                      : ""}
                                    {markup.matchedRule
                                      ? markup.matchedRule.name
                                      : "Di luar band rule"}
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <span className="text-sm text-slate-400">—</span>
                              <div className="text-[11px] text-slate-400">
                                Tanpa class
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleQuickToggleStatus(product)}
                            title={`Klik untuk ubah menjadi ${
                              product.status === "published"
                                ? "Draft"
                                : "Published"
                            }`}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition hover:scale-105 active:scale-95 disabled:opacity-50",
                              product.status === "published"
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 hover:bg-emerald-100"
                                : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 hover:bg-amber-100"
                            )}
                          >
                            {isToggling ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  product.status === "published"
                                    ? "bg-emerald-500"
                                    : "bg-amber-500"
                                )}
                              />
                            )}
                            {product.status === "published"
                              ? "Published"
                              : "Draft"}
                          </button>
                        </td>

                        <td className="pl-3 pr-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {product.status === "published" && (
                              <Link
                                href={`/product/${product.slug}`}
                                prefetch={false}
                                target="_blank"
                                title="Lihat di Katalog Publik"
                                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 shadow-2xs"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </Link>
                            )}

                            <button
                              type="button"
                              disabled={isDuplicating}
                              onClick={() => handleDuplicateProduct(product)}
                              title="Duplikat Produk Ini"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                            >
                              {isDuplicating ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Copy className="h-3.5 w-3.5 text-slate-400" />
                              )}
                              <span>Duplikat</span>
                            </button>

                            <Link
                              href={`/admin/products/${product.id}`}
                              prefetch={false}
                              title="Edit Produk"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:bg-slate-50 hover:text-slate-900"
                            >
                              <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                              <span>Edit</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteProduct(product)}
                              title="Hapus Produk"
                              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50/60 p-1.5 text-red-600 transition hover:bg-red-100 shadow-2xs"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Footer Pagination */}
          <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/50 px-6 py-4 sm:flex-row">
            <p className="text-xs text-slate-500">
              Menampilkan{" "}
              <span className="font-semibold text-slate-900">
                {totalItems === 0 ? 0 : startIndex + 1}
              </span>{" "}
              –{" "}
              <span className="font-semibold text-slate-900">
                {Math.min(startIndex + pageSize, totalItems)}
              </span>{" "}
              dari{" "}
              <span className="font-semibold text-slate-900">{totalItems}</span>{" "}
              produk
              {isLoadingPage && (
                <span className="ml-2 inline-flex items-center gap-1 text-slate-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Memuat...
                </span>
              )}
            </p>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(
                    (page) =>
                      page === 1 ||
                      page === totalPages ||
                      Math.abs(page - currentPage) <= 1
                  )
                  .reduce<(number | "ellipsis")[]>((acc, page, idx, arr) => {
                    if (idx > 0 && page - (arr[idx - 1] as number) > 1) {
                      acc.push("ellipsis");
                    }
                    acc.push(page);
                    return acc;
                  }, [])
                  .map((item, idx) =>
                    item === "ellipsis" ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-xs text-slate-400"
                      >
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handlePageChange(item)}
                        className={cn(
                          "h-8 min-w-[32px] rounded-lg px-2 text-xs font-semibold transition",
                          currentPage === item
                            ? "bg-slate-900 text-white shadow-2xs"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        )}
                      >
                        {item}
                      </button>
                    )
                  )}
              </div>

              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {confirmDeleteProduct && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Hapus Produk Ini?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Apakah Anda yakin ingin menghapus{" "}
                  <span className="font-semibold text-slate-900">
                    &ldquo;{confirmDeleteProduct.name}&rdquo;
                  </span>
                  ? Seluruh foto produk terkait juga akan dihapus secara
                  permanen.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteProduct(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menghapus...
                  </>
                ) : (
                  "Ya, Hapus Permanen"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Massal (Bulk Delete) */}
      {showBulkDeleteConfirm && selectedIds.length > 0 && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Hapus {selectedIds.length} Produk Sekaligus?
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Apakah Anda yakin ingin menghapus{" "}
                  <span className="font-bold text-slate-900">
                    {selectedIds.length} produk yang dipilih
                  </span>{" "}
                  secara permanen? Seluruh foto produk terkait juga akan ikut
                  dihapus.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isBulkProcessing}
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBulkProcessing}
                onClick={handleConfirmBulkDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {isBulkProcessing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menghapus {selectedIds.length} Produk...
                  </>
                ) : (
                  `Ya, Hapus ${selectedIds.length} Produk`
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
