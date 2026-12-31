"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  createAdminOrderRequestLinkAction,
  deleteAdminOrderRequestLinkAction,
  getAdminOrderRequestAction,
  updateAdminOrderRequestAction,
  updateAdminOrderRequestLinkAction,
} from "@/app/actions/order-requests";
import {
  calculatePriceRuleAction,
  type PriceRuleCalculateOut,
} from "@/app/actions/price-rules";
import Badge from "@/components/atoms/Badge";
import SendOrderWhatsAppModal from "@/components/molecules/SendOrderWhatsAppModal";
import {
  buildOrderRequestWhatsAppMessage,
  computeOrderRequestEstimatedTotal,
  isOrderRequestLinkPriced,
  ORDER_REQUESTS_UPDATED_EVENT,
  type OrderRequestLinkOut,
  type OrderRequestOut,
} from "@/lib/order-requests";
import { formatDateWIB, formatIDR } from "@/lib/utils";
import type { ProductClass } from "@/types/database";

interface AdminOrderRequestDetailProps {
  initialRequest: OrderRequestOut;
  productClasses: ProductClass[];
  activeYuanRate?: number | null;
}

export default function AdminOrderRequestDetail({
  initialRequest,
  productClasses,
  activeYuanRate = null,
}: AdminOrderRequestDetailProps) {
  const [req, setReq] = useState<OrderRequestOut>(initialRequest);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedPublicLink, setCopiedPublicLink] = useState(false);
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);

  // Edit Customer / Lock
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [custName, setCustName] = useState(req.cust_name);
  const [custNumber, setCustNumber] = useState(req.cust_number);
  const [isSavingHeader, setIsSavingHeader] = useState(false);

  // Add / Edit Link Modal
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<OrderRequestLinkOut | null>(
    null
  );
  const [linkUrl, setLinkUrl] = useState("");
  const [linkDesc, setLinkDesc] = useState("");
  const [linkQty, setLinkQty] = useState("1");
  const [linkName, setLinkName] = useState("");
  const [linkPrice, setLinkPrice] = useState("");
  const [linkClassId, setLinkClassId] = useState("");
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [pricePreview, setPricePreview] =
    useState<PriceRuleCalculateOut | null>(null);
  const [isCalculatingPreview, setIsCalculatingPreview] = useState(false);
  const calcSeqRef = useRef(0);

  const classMap = useMemo(
    () => new Map(productClasses.map((c) => [c.id, c.name])),
    [productClasses]
  );

  const links = useMemo(() => req.links || [], [req.links]);
  const pricedCount = useMemo(
    () => links.filter(isOrderRequestLinkPriced).length,
    [links]
  );
  const estimatedTotal = useMemo(
    () => computeOrderRequestEstimatedTotal(links),
    [links]
  );

  useEffect(() => {
    if (!isLinkModalOpen) {
      setPricePreview(null);
      setIsCalculatingPreview(false);
      return;
    }

    const yuanVal = Number(linkPrice.trim());
    if (
      !linkClassId ||
      !activeYuanRate ||
      activeYuanRate <= 0 ||
      linkPrice.trim() === "" ||
      !Number.isFinite(yuanVal) ||
      yuanVal <= 0
    ) {
      setPricePreview(null);
      setIsCalculatingPreview(false);
      return;
    }

    const seq = ++calcSeqRef.current;
    setIsCalculatingPreview(true);
    const timer = setTimeout(async () => {
      try {
        const baseIdr = Math.round(yuanVal * activeYuanRate);
        const res = await calculatePriceRuleAction({
          class_id: linkClassId,
          value: baseIdr,
        });
        if (calcSeqRef.current !== seq) return;
        setPricePreview(res.success && res.data ? res.data : null);
      } finally {
        if (calcSeqRef.current === seq) {
          setIsCalculatingPreview(false);
        }
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [isLinkModalOpen, linkPrice, linkClassId, activeYuanRate]);

  const reloadDetail = async () => {
    setIsRefreshing(true);
    try {
      const res = await getAdminOrderRequestAction(req.id);
      if (res.success && res.data) {
        setReq(res.data);
        setCustName(res.data.cust_name);
        setCustNumber(res.data.cust_number);
      } else {
        toast.error(res.error || "Gagal memuat ulang detail request.");
      }
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyPublicUrl = async () => {
    const url = `${window.location.origin}/request?number=${encodeURIComponent(req.cust_number)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPublicLink(true);
      toast.success("Link cek request publik disalin.");
      setTimeout(() => setCopiedPublicLink(false), 1500);
    } catch {
      toast.error("Gagal menyalin link.");
    }
  };

  const handleToggleLock = async () => {
    setIsSavingHeader(true);
    try {
      const res = await updateAdminOrderRequestAction(req.id, {
        cust_name: req.cust_name,
        cust_number: req.cust_number,
        is_lock: !req.is_lock,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal mengubah status kunci.");
        return;
      }
      toast.success(
        !req.is_lock
          ? "Request dikunci (customer tidak bisa ubah link)."
          : "Request dibuka kembali."
      );
      await reloadDetail();
    } finally {
      setIsSavingHeader(false);
    }
  };

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custNumber.trim()) {
      toast.error("Nama dan nomor HP wajib diisi.");
      return;
    }
    setIsSavingHeader(true);
    try {
      const res = await updateAdminOrderRequestAction(req.id, {
        cust_name: custName.trim(),
        cust_number: custNumber.trim(),
        is_lock: req.is_lock,
      });
      if (!res.success) {
        toast.error(res.error || "Gagal memperbarui info customer.");
        return;
      }
      toast.success("Info customer diperbarui.");
      setIsEditingHeader(false);
      await reloadDetail();
    } finally {
      setIsSavingHeader(false);
    }
  };

  const openAddLinkModal = () => {
    setEditingLink(null);
    setLinkUrl("");
    setLinkDesc("");
    setLinkQty("1");
    setLinkName("");
    setLinkPrice("");
    setLinkClassId(productClasses[0]?.id || "");
    setIsLinkModalOpen(true);
  };

  const openEditLinkModal = (link: OrderRequestLinkOut) => {
    setEditingLink(link);
    setLinkUrl(link.url_link || "");
    setLinkDesc(link.description || "");
    setLinkQty(String(link.qty || 1));
    setLinkName(link.name || "");
    setLinkPrice(link.price != null ? String(link.price) : "");
    setLinkClassId(link.product_class_id || productClasses[0]?.id || "");
    setIsLinkModalOpen(true);
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkUrl.trim()) {
      toast.error("URL link wajib diisi.");
      return;
    }

    const parsedPrice =
      linkPrice.trim() !== "" ? Number(linkPrice.trim()) : null;

    setIsSavingLink(true);
    try {
      const payload = {
        order_request_id: req.id,
        url_link: linkUrl.trim(),
        description: linkDesc.trim(),
        qty: Math.max(1, Math.trunc(Number(linkQty) || 1)),
        name: linkName.trim(),
        price: parsedPrice,
        product_class_id: linkClassId || null,
      };

      const res = editingLink
        ? await updateAdminOrderRequestLinkAction(editingLink.id, payload)
        : await createAdminOrderRequestLinkAction(payload);

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan link.");
        return;
      }

      toast.success(
        editingLink ? "Link & harga berhasil diperbarui." : "Link ditambahkan."
      );
      window.dispatchEvent(new Event(ORDER_REQUESTS_UPDATED_EVENT));
      setIsLinkModalOpen(false);
      await reloadDetail();
    } finally {
      setIsSavingLink(false);
    }
  };

  const handleDeleteLink = async (link: OrderRequestLinkOut) => {
    if (!window.confirm(`Hapus link "${link.name || link.url_link}"?`)) return;
    const res = await deleteAdminOrderRequestLinkAction(link.id, req.id);
    if (!res.success) {
      toast.error(res.error || "Gagal menghapus link.");
      return;
    }
    toast.success("Link dihapus.");
    window.dispatchEvent(new Event(ORDER_REQUESTS_UPDATED_EVENT));
    await reloadDetail();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <Link
              href="/admin/order-requests"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Daftar Request</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {req.cust_name}
              </h1>
              <span className="font-mono text-xs text-slate-500">
                {req.cust_number}
              </span>
              {req.is_lock ? (
                <Badge variant="warning" className="gap-1">
                  <Lock className="h-3 w-3" />
                  <span>Terkunci</span>
                </Badge>
              ) : (
                <Badge variant="info">Terbuka</Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Dibuat: {formatDateWIB(req.created_at)} •{" "}
              {pricedCount}/{links.length} link terisi lengkap
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsWaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Kirim ke WA</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyPublicUrl()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copiedPublicLink ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedPublicLink ? "Disalin" : "Link Publik"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditingHeader((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Customer</span>
            </button>

            <button
              type="button"
              disabled={isSavingHeader}
              onClick={() => void handleToggleLock()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                req.is_lock
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
              }`}
            >
              {req.is_lock ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Buka Kunci</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  <span>Kunci Request</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isRefreshing}
              onClick={() => void reloadDetail()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {isEditingHeader && (
          <form
            onSubmit={handleSaveHeader}
            className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-end dark:border-slate-800"
          >
            <div className="flex-1">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Nama Customer
              </label>
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex-1">
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Nomor HP
              </label>
              <input
                type="text"
                required
                value={custNumber}
                onChange={(e) => setCustNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              disabled={isSavingHeader}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              Simpan Info
            </button>
          </form>
        )}
      </div>

      {/* Summary + Add Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Estimasi Total Kalkulasi (IDR)
          </p>
          <p className="text-lg font-extrabold text-slate-900 dark:text-white">
            {estimatedTotal > 0 ? formatIDR(estimatedTotal) : "-"}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddLinkModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Link</span>
        </button>
      </div>

      {/* Links Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Link & Catatan</th>
                <th className="px-5 py-3">Nama & Klasifikasi</th>
                <th className="px-5 py-3 text-right">Qty</th>
                <th className="px-5 py-3 text-right">Harga (CNY)</th>
                <th className="px-5 py-3 text-right">Kalkulasi (IDR)</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {links.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    Belum ada link pada request ini.
                  </td>
                </tr>
              ) : (
                links.map((link) => {
                  const ready = isOrderRequestLinkPriced(link);
                  return (
                    <tr key={link.id}>
                      <td className="max-w-xs px-5 py-3.5">
                        <a
                          href={link.url_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-full items-center gap-1 font-medium text-[#2323FF] hover:underline dark:text-[#00F0FF]"
                        >
                          <span className="truncate">{link.url_link}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                        {link.description && (
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {link.description}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {link.name || "-"}
                          </span>
                          {ready ? (
                            <Badge variant="success">Siap</Badge>
                          ) : (
                            <Badge variant="warning">Belum Lengkap</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {link.product_class_id
                            ? classMap.get(link.product_class_id) ||
                              link.product_class_id
                            : "Belum pilih klasifikasi"}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold">
                        {link.qty}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono">
                        {link.price != null ? `¥${link.price}` : "-"}
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                        {link.calculated_price != null
                          ? formatIDR(link.calculated_price)
                          : "-"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditLinkModal(link)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>Isi / Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteLink(link)}
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400"
                            title="Hapus link"
                          >
                            <Trash2 className="h-3 w-3" />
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
      </div>

      {/* Modal Add / Edit Link */}
      {isLinkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingLink ? "Lengkapi / Edit Link Produk" : "Tambah Link"}
              </h2>
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLink} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  URL Link *
                </label>
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nama Produk (untuk Order)
                </label>
                <input
                  type="text"
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  placeholder="Contoh: Tas Selempang Kanvas"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Harga (CNY)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={linkPrice}
                    onChange={(e) => setLinkPrice(e.target.value)}
                    placeholder="Contoh: 50"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Qty *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={linkQty}
                    onChange={(e) => setLinkQty(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Klasifikasi
                  </label>
                  <select
                    value={linkClassId}
                    onChange={(e) => setLinkClassId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">-- Pilih --</option>
                    {productClasses.map((pc) => (
                      <option key={pc.id} value={pc.id}>
                        {pc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Deskripsi / Catatan
                </label>
                <textarea
                  rows={2}
                  value={linkDesc}
                  onChange={(e) => setLinkDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {(isCalculatingPreview || pricePreview) && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                  {isCalculatingPreview ? (
                    <div className="flex items-center gap-2 text-[11px] text-indigo-800 dark:text-indigo-200">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Menghitung preview harga IDR...</span>
                    </div>
                  ) : (
                    pricePreview && (
                      <div className="space-y-1 text-[11px] text-indigo-950 dark:text-indigo-100">
                        <div className="flex items-center justify-between">
                          <span>
                            Kurs {formatIDR(activeYuanRate || 0)} • Dasar{" "}
                            {formatIDR(pricePreview.base)}
                          </span>
                          {pricePreview.matched_rule?.name && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
                              {pricePreview.matched_rule.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-0.5 text-xs font-extrabold">
                          <span>Preview Harga Satuan (IDR)</span>
                          <span>{formatIDR(pricePreview.display_price)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] opacity-85">
                          <span>
                            Subtotal ({Math.max(1, Math.trunc(Number(linkQty) || 1))}x)
                          </span>
                          <span className="font-bold">
                            {formatIDR(
                              pricePreview.display_price *
                                Math.max(1, Math.trunc(Number(linkQty) || 1))
                            )}
                          </span>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsLinkModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {isSavingLink && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <SendOrderWhatsAppModal
        isOpen={isWaModalOpen}
        initialPhone={req.cust_number}
        initialMessage={buildOrderRequestWhatsAppMessage(
          req,
          typeof window !== "undefined"
            ? `${window.location.origin}/request?number=${encodeURIComponent(req.cust_number)}`
            : `/request?number=${encodeURIComponent(req.cust_number)}`
        )}
        customerName={req.cust_name}
        orderCode="Request by Link"
        onClose={() => setIsWaModalOpen(false)}
      />
    </div>
  );
}
