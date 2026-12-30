"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "react-toastify";
import Badge from "@/components/atoms/Badge";
import ThemeToggleButton from "@/components/atoms/ThemeToggleButton";
import {
  computeOrderRequestEstimatedTotal,
  isOrderRequestLinkPriced,
  type OrderRequestCheckOut,
  type OrderRequestConvertOut,
  type OrderRequestLinkOut,
  type OrderRequestOut,
} from "@/lib/order-requests";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface PublicOrderRequestClientProps {
  storeName: string;
}

interface DraftLinkRow {
  url_link: string;
  description: string;
  qty: string;
}

export default function PublicOrderRequestClient({
  storeName,
}: PublicOrderRequestClientProps) {
  const searchParams = useSearchParams();
  const initialNumber = searchParams.get("number") || "";

  const [activeTab, setActiveTab] = useState<"create" | "lookup">(
    initialNumber ? "lookup" : "create"
  );

  // Create form state
  const [custName, setCustName] = useState("");
  const [custNumber, setCustNumber] = useState("");
  const [draftLinks, setDraftLinks] = useState<DraftLinkRow[]>([
    { url_link: "", description: "", qty: "1" },
  ]);
  const [isCreating, setIsCreating] = useState(false);

  // Lookup state
  const [lookupNumber, setLookupNumber] = useState(initialNumber);
  const [requests, setRequests] = useState<OrderRequestOut[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Per-request interactive state
  const [newLinkDrafts, setNewLinkDrafts] = useState<
    Record<string, DraftLinkRow>
  >({});
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);
  const [addingLinkForReqId, setAddingLinkForReqId] = useState<string | null>(
    null
  );
  const [checkResults, setCheckResults] = useState<
    Record<string, OrderRequestCheckOut>
  >({});
  const [checkingReqId, setCheckingReqId] = useState<string | null>(null);
  const [convertingReqId, setConvertingReqId] = useState<string | null>(null);
  const [convertedOrders, setConvertedOrders] = useState<
    Record<string, OrderRequestConvertOut>
  >({});

  const fetchRequestsByNumber = useCallback(async (rawNumber: string) => {
    const cleaned = rawNumber.trim();
    if (!cleaned) {
      setLookupError("Masukkan nomor WhatsApp / HP terlebih dahulu.");
      return;
    }

    setIsSearching(true);
    setLookupError(null);
    setHasSearched(true);
    try {
      const res = await fetch(
        `/api/public/order-requests/by-number/${encodeURIComponent(cleaned)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setRequests([]);
        setLookupError(
          json?.error?.message || "Request dengan nomor tersebut tidak ditemukan."
        );
        return;
      }

      const data = json.data;
      const normalized: OrderRequestOut[] = Array.isArray(data)
        ? data
        : data
        ? [data]
        : [];
      setRequests(normalized);
    } catch {
      setLookupError("Gagal terhubung ke server.");
    } finally {
      setIsSearching(false);
    }
  }, []);

  useEffect(() => {
    if (initialNumber.trim()) {
      void fetchRequestsByNumber(initialNumber);
    }
  }, [initialNumber, fetchRequestsByNumber]);

  const handleDraftLinkChange = (
    idx: number,
    field: keyof DraftLinkRow,
    val: string
  ) => {
    setDraftLinks((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedLinks = draftLinks
      .map((l) => ({
        url_link: l.url_link.trim(),
        description: l.description.trim(),
        qty: Math.max(1, Math.trunc(Number(l.qty) || 1)),
      }))
      .filter((l) => l.url_link !== "");

    if (!custName.trim() || !custNumber.trim() || cleanedLinks.length === 0) {
      toast.error("Nama, nomor HP, dan minimal 1 link produk wajib diisi.");
      return;
    }

    setIsCreating(true);
    try {
      const res = await fetch("/api/public/order-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cust_name: custName.trim(),
          cust_number: custNumber.trim(),
          links: cleanedLinks,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        toast.error(json?.error?.message || "Gagal membuat request order.");
        return;
      }

      toast.success(
        "Request berhasil dikirim! Admin akan segera mengisi estimasi harga."
      );
      const savedNum = custNumber.trim();
      setLookupNumber(savedNum);
      setCustName("");
      setCustNumber("");
      setDraftLinks([{ url_link: "", description: "", qty: "1" }]);
      setActiveTab("lookup");
      await fetchRequestsByNumber(savedNum);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleUpdateQty = async (
    reqId: string,
    link: OrderRequestLinkOut,
    nextQty: number
  ) => {
    if (nextQty < 1) return;
    setBusyLinkId(link.id);
    try {
      const res = await fetch(`/api/public/order-request-links/${link.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qty: nextQty }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        toast.error(json?.error?.message || "Gagal memperbarui jumlah item.");
        return;
      }
      toast.success("Jumlah item diperbarui.");
      setCheckResults((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      await fetchRequestsByNumber(lookupNumber);
    } finally {
      setBusyLinkId(null);
    }
  };

  const handleDeleteLink = async (reqId: string, linkId: string) => {
    if (!window.confirm("Hapus link produk ini dari request?")) return;
    setBusyLinkId(linkId);
    try {
      const res = await fetch(`/api/public/order-request-links/${linkId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        toast.error(json?.error?.message || "Gagal menghapus link.");
        return;
      }
      toast.success("Link dihapus dari request.");
      setCheckResults((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      await fetchRequestsByNumber(lookupNumber);
    } finally {
      setBusyLinkId(null);
    }
  };

  const handleAddLinkToRequest = async (reqId: string, e: React.FormEvent) => {
    e.preventDefault();
    const draft = newLinkDrafts[reqId] || {
      url_link: "",
      description: "",
      qty: "1",
    };
    if (!draft.url_link.trim()) {
      toast.error("URL link produk wajib diisi.");
      return;
    }

    setAddingLinkForReqId(reqId);
    try {
      const res = await fetch("/api/public/order-request-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_request_id: reqId,
          url_link: draft.url_link.trim(),
          description: draft.description.trim(),
          qty: Math.max(1, Math.trunc(Number(draft.qty) || 1)),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        toast.error(json?.error?.message || "Gagal menambahkan link.");
        return;
      }
      toast.success("Link baru ditambahkan ke request.");
      setNewLinkDrafts((prev) => ({
        ...prev,
        [reqId]: { url_link: "", description: "", qty: "1" },
      }));
      setCheckResults((prev) => {
        const next = { ...prev };
        delete next[reqId];
        return next;
      });
      await fetchRequestsByNumber(lookupNumber);
    } finally {
      setAddingLinkForReqId(null);
    }
  };

  const handleCheckReady = async (reqId: string) => {
    setCheckingReqId(reqId);
    try {
      const res = await fetch(`/api/public/order-requests/check/${reqId}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.data) {
        toast.error(json?.error?.message || "Gagal mengecek kesiapan request.");
        return;
      }
      setCheckResults((prev) => ({ ...prev, [reqId]: json.data }));
    } finally {
      setCheckingReqId(null);
    }
  };

  const handleConvertToOrder = async (reqId: string) => {
    setConvertingReqId(reqId);
    try {
      const res = await fetch(`/api/public/order-requests/convert/${reqId}`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.data) {
        toast.error(
          json?.error?.message || "Gagal mengonversi request ke order."
        );
        return;
      }
      setConvertedOrders((prev) => ({ ...prev, [reqId]: json.data }));
      toast.success(`Order ${json.data.order_code} berhasil dibuat!`);
    } finally {
      setConvertingReqId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
              {storeName}
            </span>
            <span className="rounded-md bg-[#2323FF]/10 px-2 py-0.5 text-[10px] font-bold text-[#2323FF] dark:bg-[#00F0FF]/15 dark:text-[#00F0FF]">
              Request by Link
            </span>
          </Link>

          <div className="flex items-center gap-3 text-xs font-semibold">
            <Link
              href="/catalog"
              className="text-slate-600 transition hover:text-[#2323FF] dark:text-slate-300 dark:hover:text-[#00F0FF]"
            >
              Katalog
            </Link>
            <Link
              href="/track"
              className="text-slate-600 transition hover:text-[#2323FF] dark:text-slate-300 dark:hover:text-[#00F0FF]"
            >
              Lacak Order
            </Link>
            <ThemeToggleButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Hero */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <h1 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            <Link2 className="h-5 w-5 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Titip Beli via Link Produk</span>
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Kirim link produk dari marketplace luar negeri (Taobao, 1688, Tmall, dll). Tim admin kami akan menghitung estimasi harga IDR, lalu kamu bisa langsung konversi menjadi order resmi.
          </p>

          {/* Tabs */}
          <div className="mt-5 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("create")}
              className={`rounded-lg px-4 py-2 font-semibold transition ${
                activeTab === "create"
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              Buat Request Baru
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("lookup")}
              className={`rounded-lg px-4 py-2 font-semibold transition ${
                activeTab === "lookup"
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
              }`}
            >
              Cek Request Saya
            </button>
          </div>
        </div>

        {activeTab === "create" ? (
          <form
            onSubmit={handleCreateRequest}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Kamu *
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nomor WhatsApp / HP *
                </label>
                <input
                  type="text"
                  required
                  value={custNumber}
                  onChange={(e) => setCustNumber(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Daftar Link Produk *
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setDraftLinks((prev) => [
                      ...prev,
                      { url_link: "", description: "", qty: "1" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Link</span>
                </button>
              </div>

              <div className="space-y-3">
                {draftLinks.map((row, idx) => (
                  <div
                    key={`draft-link-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <div className="flex-1">
                        <input
                          type="url"
                          required
                          value={row.url_link}
                          onChange={(e) =>
                            handleDraftLinkChange(idx, "url_link", e.target.value)
                          }
                          placeholder="https://item.taobao.com/item.htm?id=..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="w-full sm:w-24">
                        <input
                          type="number"
                          min={1}
                          required
                          value={row.qty}
                          onChange={(e) =>
                            handleDraftLinkChange(idx, "qty", e.target.value)
                          }
                          placeholder="Qty"
                          aria-label="Jumlah"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      {draftLinks.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftLinks((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 py-2 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-slate-900 dark:text-red-400"
                          title="Hapus baris"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={row.description}
                      onChange={(e) =>
                        handleDraftLinkChange(idx, "description", e.target.value)
                      }
                      placeholder="Catatan varian / warna / ukuran (opsional)"
                      className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2323FF] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#1a1acc] disabled:opacity-50 dark:bg-[#00F0FF] dark:text-slate-950"
              >
                {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Kirim Request</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            {/* Search by number */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchRequestsByNumber(lookupNumber);
              }}
              className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={lookupNumber}
                  onChange={(e) => setLookupNumber(e.target.value)}
                  placeholder="Masukkan nomor WhatsApp / HP yang dipakai saat request..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
              >
                {isSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Cek Request</span>
              </button>
            </form>

            {lookupError && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{lookupError}</span>
              </div>
            )}

            {hasSearched && !isSearching && !lookupError && requests.length === 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                Belum ada request untuk nomor tersebut.
              </div>
            )}

            {requests.map((req) => {
              const estTotal = computeOrderRequestEstimatedTotal(
                req.links || []
              );
              const checkRes = checkResults[req.id];
              const converted = convertedOrders[req.id];
              const draft = newLinkDrafts[req.id] || {
                url_link: "",
                description: "",
                qty: "1",
              };

              return (
                <div
                  key={req.id}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                          {req.cust_name}
                        </h2>
                        <span className="font-mono text-xs text-slate-500">
                          {req.cust_number}
                        </span>
                        {req.is_lock ? (
                          <Badge variant="warning" className="gap-1">
                            <Lock className="h-3 w-3" />
                            <span>Terkunci Admin</span>
                          </Badge>
                        ) : (
                          <Badge variant="info">Terbuka</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Dibuat: {formatDateWIB(req.created_at)} •{" "}
                        {(req.links || []).length} item link
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">
                        Estimasi Total (IDR)
                      </p>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {estTotal > 0 ? formatIDR(estTotal) : "Menunggu Admin"}
                      </p>
                    </div>
                  </div>

                  {/* Links list */}
                  <div className="space-y-2.5">
                    {(req.links || []).map((link) => {
                      const ready = isOrderRequestLinkPriced(link);
                      const isBusy = busyLinkId === link.id;
                      return (
                        <div
                          key={link.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-center dark:border-slate-800"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {link.name || "Menunggu nama barang dari admin"}
                              </span>
                              {ready ? (
                                <Badge variant="success">Harga Siap</Badge>
                              ) : (
                                <Badge variant="neutral">Menunggu Admin</Badge>
                              )}
                            </div>

                            <a
                              href={link.url_link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-[#2323FF] hover:underline dark:text-[#00F0FF]"
                            >
                              <span className="truncate">{link.url_link}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>

                            {link.description && (
                              <p className="text-[11px] text-slate-500">
                                Catatan: {link.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="text-right">
                              <p className="text-[11px] text-slate-500">
                                Harga Satuan
                              </p>
                              <p className="text-xs font-bold text-slate-900 dark:text-white">
                                {link.calculated_price
                                  ? formatIDR(link.calculated_price)
                                  : "-"}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={
                                  req.is_lock || isBusy || link.qty <= 1
                                }
                                onClick={() =>
                                  void handleUpdateQty(
                                    req.id,
                                    link,
                                    link.qty - 1
                                  )
                                }
                                className="h-7 w-7 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                              >
                                -
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-semibold">
                                {link.qty}
                              </span>
                              <button
                                type="button"
                                disabled={req.is_lock || isBusy}
                                onClick={() =>
                                  void handleUpdateQty(
                                    req.id,
                                    link,
                                    link.qty + 1
                                  )
                                }
                                className="h-7 w-7 rounded-lg border border-slate-200 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                              >
                                +
                              </button>
                            </div>

                            {!req.is_lock && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleDeleteLink(req.id, link.id)
                                }
                                className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900/50 dark:text-red-400"
                                title="Hapus link"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add link to existing unlocked request */}
                  {!req.is_lock && !converted && (
                    <form
                      onSubmit={(e) => void handleAddLinkToRequest(req.id, e)}
                      className="flex flex-col gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/30"
                    >
                      <input
                        type="url"
                        required
                        value={draft.url_link}
                        onChange={(e) =>
                          setNewLinkDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, url_link: e.target.value },
                          }))
                        }
                        placeholder="Tambah link baru (https://...)"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="text"
                        value={draft.description}
                        onChange={(e) =>
                          setNewLinkDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, description: e.target.value },
                          }))
                        }
                        placeholder="Catatan (opsional)"
                        className="sm:w-44 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        min={1}
                        value={draft.qty}
                        onChange={(e) =>
                          setNewLinkDrafts((prev) => ({
                            ...prev,
                            [req.id]: { ...draft, qty: e.target.value },
                          }))
                        }
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={addingLinkForReqId === req.id}
                        className="inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                      >
                        {addingLinkForReqId === req.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        <span>Tambah</span>
                      </button>
                    </form>
                  )}

                  {/* Check & Convert Footer */}
                  {converted ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <p className="font-bold">
                            Berhasil dikonversi menjadi Order{" "}
                            <span className="font-mono">
                              {converted.order_code}
                            </span>
                          </p>
                          <p className="text-[11px] opacity-85">
                            Simpan kode order ini untuk melacak pesanan & upload bukti bayar.
                          </p>
                        </div>
                      </div>
                      <Link
                        href={`/track?code=${encodeURIComponent(converted.order_code)}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>Lacak Order</span>
                      </Link>
                    </div>
                  ) : (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={checkingReqId === req.id}
                          onClick={() => void handleCheckReady(req.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {checkingReqId === req.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>Cek Kesiapan Order</span>
                        </button>

                        {checkRes?.ready && (
                          <button
                            type="button"
                            disabled={convertingReqId === req.id}
                            onClick={() => void handleConvertToOrder(req.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {convertingReqId === req.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>Konversi Jadi Order</span>
                          </button>
                        )}
                      </div>

                      {checkRes && !checkRes.ready && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                          <p className="font-semibold">
                            Belum siap dikonversi — masih ada{" "}
                            {checkRes.not_ready_links.length} link yang belum dilengkapi admin:
                          </p>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px]">
                            {checkRes.not_ready_links.map((nl) => (
                              <li key={nl.id}>
                                <span className="font-medium">{nl.url_link}</span>{" "}
                                — kurang:{" "}
                                <span className="font-mono font-semibold">
                                  {(nl.missing || []).join(", ")}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
