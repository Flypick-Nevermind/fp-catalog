"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  ChevronDown,
  ClipboardList,
  Coins,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Handshake,
  Landmark,
  Layers,
  LayoutDashboard,
  Link2,
  ListOrdered,
  Megaphone,
  Menu,
  MessageCircle,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import type { AdminUser } from "@/lib/auth-token";
import { listAdminOrderPaymentsAction } from "@/app/actions/order-payments";
import { listAdminOrderRequestsAction } from "@/app/actions/order-requests";
import {
  countOrderRequestsNeedingPricing,
  ORDER_REQUESTS_UPDATED_EVENT,
} from "@/lib/order-requests";
import { PAYMENT_STATUS_UPDATED_EVENT } from "@/lib/payment-utils";
import AdminProfileMenu from "@/components/molecules/AdminProfileMenu";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import { SIDEBAR_STORAGE_KEY } from "@/constants/storage";

interface AdminShellProps {
  user: AdminUser | null;
  initialWaitingApprovalCount?: number;
  initialPendingRequestsCount?: number;
  children: React.ReactNode;
}

function getPageTitle(pathname: string): string {
  if (pathname === "/admin/ads/new") return "Buat Iklan Baru";
  if (pathname.startsWith("/admin/ads/")) return "Edit Iklan";
  if (pathname.startsWith("/admin/ads")) return "Kelola Iklan";
  if (pathname.startsWith("/admin/categories")) return "Kelola Kategori";
  if (pathname.startsWith("/admin/product-classes")) return "Klasifikasi Produk";
  if (pathname.startsWith("/admin/price-rules")) return "Pricing Rules";
  if (pathname.startsWith("/admin/yuan-rates")) return "Kurs Yuan";
  if (pathname === "/admin/orders/new") return "Buat Order Baru";
  if (pathname.startsWith("/admin/orders/")) return "Detail Order";
  if (pathname.startsWith("/admin/orders")) return "Kelola Order";
  if (pathname.startsWith("/admin/order-requests/")) return "Detail Request by Link";
  if (pathname.startsWith("/admin/order-requests")) return "Request by Link";
  if (pathname.startsWith("/admin/order-payments")) return "Pembayaran Order";
  if (pathname.startsWith("/admin/po-batch-reports")) return "Laporan Margin PO";
  if (pathname.startsWith("/admin/po-batches/")) return "Partner PO Batch";
  if (pathname.startsWith("/admin/po-batches")) return "Jadwal PO";
  if (pathname.startsWith("/admin/third-parties")) return "Master Partner";
  if (pathname.startsWith("/admin/banks")) return "Bank & Rekening";
  if (pathname.startsWith("/admin/order-statuses")) return "Status Order";
  if (pathname.startsWith("/admin/tnc")) return "Syarat & Ketentuan";
  if (pathname.startsWith("/admin/whatsapp")) return "WhatsApp Gateway";
  if (pathname.startsWith("/admin/users")) return "Kelola Admin";
  if (pathname === "/admin/products/new") return "Tambah Produk";
  if (pathname.startsWith("/admin/products/")) return "Edit Produk";
  if (pathname.startsWith("/admin/products")) return "Kelola Produk";
  return "Dashboard";
}

export default function AdminShell({
  user,
  initialWaitingApprovalCount = 0,
  initialPendingRequestsCount = 0,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [waitingApprovalCount, setWaitingApprovalCount] = useState(
    initialWaitingApprovalCount
  );
  const [pendingRequestsCount, setPendingRequestsCount] = useState(
    initialPendingRequestsCount
  );
  const isSettingsRouteActive =
    pathname.startsWith("/admin/banks") ||
    pathname.startsWith("/admin/third-parties") ||
    pathname.startsWith("/admin/order-statuses") ||
    pathname.startsWith("/admin/whatsapp") ||
    pathname.startsWith("/admin/tnc") ||
    pathname.startsWith("/admin/users");
  const [settingsOpen, setSettingsOpen] = useState(isSettingsRouteActive);
  const isSuperAdmin = user?.role === "superadmin";

  useEffect(() => {
    if (isSettingsRouteActive) {
      setSettingsOpen(true);
    }
  }, [isSettingsRouteActive]);

  useEffect(() => {
    setWaitingApprovalCount(initialWaitingApprovalCount);
  }, [initialWaitingApprovalCount]);

  useEffect(() => {
    setPendingRequestsCount(initialPendingRequestsCount);
  }, [initialPendingRequestsCount]);

  const refreshPendingRequestsCount = useCallback(async () => {
    if (!user || pathname === "/admin/login") return;
    try {
      const res = await listAdminOrderRequestsAction();
      if (res.success && Array.isArray(res.data)) {
        setPendingRequestsCount(countOrderRequestsNeedingPricing(res.data));
      }
    } catch {
      // Abaikan kegagalan polling badge sidebar
    }
  }, [user, pathname]);

  useEffect(() => {
    void refreshPendingRequestsCount();
  }, [refreshPendingRequestsCount]);

  useEffect(() => {
    if (!user) return;
    const handleUpdated = () => {
      void refreshPendingRequestsCount();
    };
    window.addEventListener(ORDER_REQUESTS_UPDATED_EVENT, handleUpdated);
    return () => {
      window.removeEventListener(ORDER_REQUESTS_UPDATED_EVENT, handleUpdated);
    };
  }, [user, refreshPendingRequestsCount]);

  const refreshWaitingApprovalCount = useCallback(async () => {
    if (!isSuperAdmin || pathname === "/admin/login") return;
    try {
      const res = await listAdminOrderPaymentsAction({
        approval: "waiting_approval",
      });
      if (res.success && Array.isArray(res.data)) {
        setWaitingApprovalCount(res.data.length);
      }
    } catch {
      // Abaikan kegagalan polling badge sidebar
    }
  }, [isSuperAdmin, pathname]);

  useEffect(() => {
    void refreshWaitingApprovalCount();
  }, [refreshWaitingApprovalCount]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    const handleUpdated = () => {
      void refreshWaitingApprovalCount();
    };
    window.addEventListener(PAYMENT_STATUS_UPDATED_EVENT, handleUpdated);
    return () => {
      window.removeEventListener(PAYMENT_STATUS_UPDATED_EVENT, handleUpdated);
    };
  }, [isSuperAdmin, refreshWaitingApprovalCount]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") {
        setCollapsed(true);
      }
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Abaikan jika localStorage tidak tersedia
      }
      return next;
    });
  };

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const pageTitle = getPageTitle(pathname);

  const navGroups = [
    {
      label: "Utama",
      items: [
        {
          label: "Dashboard",
          href: "/admin",
          icon: LayoutDashboard,
          active: pathname === "/admin",
          visible: true,
        },
      ],
    },
    {
      label: "Katalog",
      items: [
        {
          label: "Kelola Produk",
          href: "/admin/products",
          icon: Package,
          active: pathname.startsWith("/admin/products"),
          visible: true,
        },
        {
          label: "Kelola Kategori",
          href: "/admin/categories",
          icon: FolderKanban,
          active: pathname.startsWith("/admin/categories"),
          visible: true,
        },
        {
          label: "Kelola Iklan",
          href: "/admin/ads",
          icon: Megaphone,
          active: pathname.startsWith("/admin/ads"),
          visible: true,
        },
      ],
    },
    {
      label: "Transaksi & PO",
      items: [
        {
          label: "Kelola Order",
          href: "/admin/orders",
          icon: ClipboardList,
          active: pathname.startsWith("/admin/orders"),
          visible: true,
        },
        {
          label: "Request by Link",
          href: "/admin/order-requests",
          icon: Link2,
          active: pathname.startsWith("/admin/order-requests"),
          visible: true,
          badgeCount: pendingRequestsCount,
        },
        {
          label: "Pembayaran Order",
          href: "/admin/order-payments",
          icon: CreditCard,
          active: pathname.startsWith("/admin/order-payments"),
          visible: isSuperAdmin,
          badgeCount: waitingApprovalCount,
        },
        {
          label: "Jadwal PO",
          href: "/admin/po-batches",
          icon: CalendarClock,
          active: pathname.startsWith("/admin/po-batches"),
          visible: true,
        },
        {
          label: "Laporan Margin PO",
          href: "/admin/po-batch-reports",
          icon: FileSpreadsheet,
          active: pathname.startsWith("/admin/po-batch-reports"),
          visible: isSuperAdmin,
        },
      ],
    },
    {
      label: "Pricing & Kurs",
      collapsible: false,
      items: [
        {
          label: "Kurs Yuan",
          href: "/admin/yuan-rates",
          icon: Coins,
          active: pathname.startsWith("/admin/yuan-rates"),
          visible: true,
        },
        {
          label: "Klasifikasi Produk",
          href: "/admin/product-classes",
          icon: Layers,
          active: pathname.startsWith("/admin/product-classes"),
          visible: true,
        },
        {
          label: "Pricing Rules",
          href: "/admin/price-rules",
          icon: SlidersHorizontal,
          active: pathname.startsWith("/admin/price-rules"),
          visible: true,
        },
      ],
    },
    {
      label: "Pengaturan & Sistem",
      collapsible: true,
      items: [
        {
          label: "Bank & Rekening",
          href: "/admin/banks",
          icon: Landmark,
          active: pathname.startsWith("/admin/banks"),
          visible: isSuperAdmin,
        },
        {
          label: "Partner / Third Party",
          href: "/admin/third-parties",
          icon: Handshake,
          active: pathname.startsWith("/admin/third-parties"),
          visible: isSuperAdmin,
        },
        {
          label: "Status Order",
          href: "/admin/order-statuses",
          icon: ListOrdered,
          active: pathname.startsWith("/admin/order-statuses"),
          visible: isSuperAdmin,
        },
        {
          label: "WhatsApp",
          href: "/admin/whatsapp",
          icon: MessageCircle,
          active: pathname.startsWith("/admin/whatsapp"),
          visible: true,
        },
        {
          label: "Syarat & Ketentuan",
          href: "/admin/tnc",
          icon: FileText,
          active: pathname.startsWith("/admin/tnc"),
          visible: isSuperAdmin,
        },
        {
          label: "Kelola Admin",
          href: "/admin/users",
          icon: Users,
          active: pathname.startsWith("/admin/users"),
          visible: isSuperAdmin,
        },
      ],
    },
  ]
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.visible),
    }))
    .filter((group) => group.items.length > 0);

  const renderSidebarContent = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div
        className={`flex h-16 items-center border-b border-slate-200 ${
          isCollapsed ? "justify-center px-3" : "justify-between px-5"
        }`}
      >
        <Link
          href="/admin"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 overflow-hidden"
          title="FP Catalog Admin"
        >
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-2xs ring-1 ring-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/flypick-logo.png"
              alt="Flypick Logo"
              className="h-full w-full object-cover"
            />
          </div>
          {!isCollapsed && (
            <div className="truncate">
              <p className="text-sm font-bold text-slate-900">FP Catalog</p>
              <p className="text-[11px] text-slate-500">Admin Panel</p>
            </div>
          )}
        </Link>

        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {navGroups.map((group, groupIdx) => {
          const isCollapsible = "collapsible" in group && group.collapsible;
          const showGroupItems = isCollapsed || !isCollapsible || settingsOpen;
          return (
            <div key={group.label} className="space-y-1">
              {isCollapsed ? (
                groupIdx > 0 && (
                  <div className="mx-2 mb-2 border-t border-slate-200 dark:border-slate-800" />
                )
              ) : isCollapsible ? (
                <button
                  type="button"
                  onClick={() => setSettingsOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-1 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      settingsOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : (
                <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </p>
              )}
              {showGroupItems &&
                group.items.map((item) => {
                  const Icon = item.icon;
                  const badgeCount =
                    "badgeCount" in item && typeof item.badgeCount === "number"
                      ? item.badgeCount
                      : 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      title={
                        isCollapsed
                          ? badgeCount > 0
                            ? `${item.label} (${badgeCount} menunggu verifikasi)`
                            : item.label
                          : undefined
                      }
                      className={`flex items-center rounded-xl py-2.5 text-xs font-semibold transition ${
                        isCollapsed ? "justify-center px-2" : "gap-3 px-3"
                      } ${
                        item.active
                          ? "bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-slate-950"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      }`}
                    >
                      <span className="relative shrink-0">
                        <Icon className="h-4 w-4" />
                        {isCollapsed && badgeCount > 0 && (
                          <span
                            aria-label={`${badgeCount} menunggu verifikasi`}
                            className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-indigo-500 ring-2 ring-white dark:ring-slate-900"
                          />
                        )}
                      </span>
                      {!isCollapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {badgeCount > 0 && (
                            <span
                              className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                item.active
                                  ? "bg-indigo-500 text-white"
                                  : "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                              }`}
                            >
                              {badgeCount > 99 ? "99+" : badgeCount}
                            </span>
                          )}
                        </>
                      )}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>

      {/* Footer link */}
      <div className="border-t border-slate-200 p-3">
        <Link
          href="/catalog"
          target="_blank"
          title={isCollapsed ? "Lihat Katalog Publik" : undefined}
          className={`flex items-center rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 ${
            isCollapsed ? "justify-center px-2" : "justify-between px-3"
          }`}
        >
          {!isCollapsed && (
            <span className="truncate">Lihat Katalog Publik</span>
          )}
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-slate-200 bg-white transition-all duration-200 md:block print:hidden ${
          collapsed ? "w-[72px]" : "w-64"
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      <div
        className={`fixed inset-0 z-50 transition-opacity duration-200 md:hidden print:hidden ${
          mobileOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      >
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
          onClick={() => setMobileOpen(false)}
        />
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {renderSidebarContent(false, true)}
        </aside>
      </div>

      {/* Main Column */}
      <div
        className={`transition-all duration-200 print:pl-0 ${
          collapsed ? "md:pl-[72px]" : "md:pl-64"
        }`}
      >
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 md:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleCollapsed}
              className="hidden rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 md:inline-flex"
              aria-label={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
              title={collapsed ? "Perluas sidebar" : "Ciutkan sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <h1 className="text-sm font-bold text-slate-900 sm:text-base">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggleButton />
            <AdminProfileMenu user={user} />
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
