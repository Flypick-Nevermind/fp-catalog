"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  ClipboardList,
  ExternalLink,
  Handshake,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import type { BankItem } from "@/lib/payment-utils";
import type { OrderOut } from "@/app/actions/orders";
import {
  createPoBatchPartnerAction,
  createPoBatchPartnerOrderAction,
  createPoBatchPartnerPaymentAction,
  deletePoBatchPartnerAction,
  deletePoBatchPartnerOrderAction,
  deletePoBatchPartnerPaymentAction,
  listPoBatchPartnerOrdersAction,
  listPoBatchPartnerPaymentsAction,
  listPoBatchPartnersAction,
  type PoBatchPartnerOrderOut,
  type PoBatchPartnerOut,
  type PoBatchPartnerPaymentOut,
  updatePoBatchPartnerAction,
  updatePoBatchPartnerPaymentAction,
} from "@/app/actions/po-batch-partners";
import { uploadProductImageAction } from "@/app/actions/product";
import type { ThirdPartyOut } from "@/app/actions/third-parties";
import { compressPaymentProofImage } from "@/lib/payment-image-compress";
import type { PoBatchOut } from "@/lib/po-batch";
import { formatDateWIB, formatIDR } from "@/lib/utils";

interface AdminPoBatchPartnersManagerProps {
  batch: PoBatchOut;
  initialPartners: PoBatchPartnerOut[];
  thirdParties: ThirdPartyOut[];
  batchOrders: OrderOut[];
  banks: BankItem[];
  initialSelectedPartnerId: string;
  initialPartnerOrders: PoBatchPartnerOrderOut[];
  initialPartnerPayments: PoBatchPartnerPaymentOut[];
  initialPartnerPaidMap?: Record<string, number>;
}

export default function AdminPoBatchPartnersManager({
  batch,
  initialPartners,
  thirdParties,
  batchOrders,
  banks,
  initialSelectedPartnerId,
  initialPartnerOrders,
  initialPartnerPayments,
  initialPartnerPaidMap = {},
}: AdminPoBatchPartnersManagerProps) {
  const [partners, setPartners] = useState<PoBatchPartnerOut[]>(initialPartners);
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(
    initialSelectedPartnerId
  );
  const [activeTab, setActiveTab] = useState<"orders" | "payments">("orders");

  const [partnerOrders, setPartnerOrders] =
    useState<PoBatchPartnerOrderOut[]>(initialPartnerOrders);
  const [partnerPayments, setPartnerPayments] = useState<
    PoBatchPartnerPaymentOut[]
  >(initialPartnerPayments);
  const [partnerPaidMap, setPartnerPaidMap] = useState<Record<string, number>>(
    initialPartnerPaidMap
  );
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Modal Assign/Edit Partner
  const [isPartnerModalOpen, setIsPartnerModalOpen] = useState(false);
  const [editingPartner, setEditingPartner] =
    useState<PoBatchPartnerOut | null>(null);
  const [formThirdPartyId, setFormThirdPartyId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [isSavingPartner, setIsSavingPartner] = useState(false);

  // Assign Order
  const [selectedOrderIdToAssign, setSelectedOrderIdToAssign] = useState("");
  const [isAssigningOrder, setIsAssigningOrder] = useState(false);

  // Modal Payment
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] =
    useState<PoBatchPartnerPaymentOut | null>(null);
  const [payBankId, setPayBankId] = useState("");
  const [payAccNumber, setPayAccNumber] = useState("");
  const [payAccName, setPayAccName] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [payImageUrl, setPayImageUrl] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  const selectedPartner = useMemo(
    () => partners.find((p) => p.id === selectedPartnerId) || null,
    [partners, selectedPartnerId]
  );

  const assignedOrderIdSet = useMemo(
    () => new Set(partnerOrders.map((po) => po.order_id)),
    [partnerOrders]
  );

  const unassignedBatchOrders = useMemo(
    () =>
      batchOrders.filter(
        (ord) => !ord.is_voided && !assignedOrderIdSet.has(ord.id)
      ),
    [batchOrders, assignedOrderIdSet]
  );

  const totalPartnerOrdersAmount = useMemo(
    () =>
      partnerOrders.reduce(
        (sum, po) => sum + (Number(po.order?.total_amount) || 0),
        0
      ),
    [partnerOrders]
  );

  const totalPartnerPaid = useMemo(
    () =>
      partnerPayments.reduce(
        (sum, p) => sum + (Number(p.amount) || 0),
        0
      ),
    [partnerPayments]
  );

  const batchSummary = useMemo(() => {
    const activeOrders = batchOrders.filter((ord) => !ord.is_voided);
    const totalRevenue = activeOrders.reduce(
      (sum, ord) => sum + (Number(ord.total_amount) || 0),
      0
    );
    const totalPartnerExpense = Object.values(partnerPaidMap).reduce(
      (sum, val) => sum + (Number(val) || 0),
      0
    );
    const estimatedMargin = totalRevenue - totalPartnerExpense;
    const marginPercent =
      totalRevenue > 0 ? Math.round((estimatedMargin / totalRevenue) * 100) : 0;

    return {
      activeOrdersCount: activeOrders.length,
      totalRevenue,
      totalPartnerExpense,
      estimatedMargin,
      marginPercent,
    };
  }, [batchOrders, partnerPaidMap]);

  const loadPartnerDetail = async (partnerId: string) => {
    if (!partnerId) {
      setPartnerOrders([]);
      setPartnerPayments([]);
      return;
    }
    setIsLoadingDetail(true);
    try {
      const [ordRes, payRes] = await Promise.all([
        listPoBatchPartnerOrdersAction(partnerId),
        listPoBatchPartnerPaymentsAction(partnerId),
      ]);
      if (ordRes.success) setPartnerOrders(ordRes.data || []);
      if (payRes.success) {
        const list = payRes.data || [];
        setPartnerPayments(list);
        setPartnerPaidMap((prev) => ({
          ...prev,
          [partnerId]: list.reduce(
            (sum, p) => sum + (Number(p.amount) || 0),
            0
          ),
        }));
      }
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleSelectPartner = async (partnerId: string) => {
    setSelectedPartnerId(partnerId);
    setSelectedOrderIdToAssign("");
    await loadPartnerDetail(partnerId);
  };

  const reloadPartners = async (preferId?: string) => {
    const res = await listPoBatchPartnersAction(batch.id);
    if (!res.success) {
      toast.error(res.error || "Gagal memuat daftar partner.");
      return;
    }
    const nextList = res.data || [];
    setPartners(nextList);
    setPartnerPaidMap((prev) => {
      const validIds = new Set(nextList.map((p) => p.id));
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (validIds.has(k)) next[k] = v;
      }
      return next;
    });

    const targetId =
      preferId && nextList.some((p) => p.id === preferId)
        ? preferId
        : nextList.some((p) => p.id === selectedPartnerId)
        ? selectedPartnerId
        : nextList[0]?.id || "";

    setSelectedPartnerId(targetId);
    await loadPartnerDetail(targetId);
  };

  // Partner Modal Handlers
  const openCreatePartnerModal = () => {
    setEditingPartner(null);
    setFormThirdPartyId(thirdParties[0]?.id || "");
    setFormTitle("");
    setFormNotes("");
    setIsPartnerModalOpen(true);
  };

  const openEditPartnerModal = (p: PoBatchPartnerOut) => {
    setEditingPartner(p);
    setFormThirdPartyId(p.third_party_id);
    setFormTitle(p.title || "");
    setFormNotes(p.notes || "");
    setIsPartnerModalOpen(true);
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formThirdPartyId || !formTitle.trim()) {
      toast.error("Partner dan judul tugas wajib diisi.");
      return;
    }

    setIsSavingPartner(true);
    try {
      const payload = {
        po_batch_id: batch.id,
        third_party_id: formThirdPartyId,
        title: formTitle.trim(),
        notes: formNotes.trim(),
      };
      const res = editingPartner
        ? await updatePoBatchPartnerAction(editingPartner.id, payload)
        : await createPoBatchPartnerAction(payload);

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan partner batch.");
        return;
      }

      toast.success(
        editingPartner
          ? "Partner batch diperbarui."
          : "Partner ditambahkan ke PO batch."
      );
      setIsPartnerModalOpen(false);
      await reloadPartners(res.data?.id);
    } finally {
      setIsSavingPartner(false);
    }
  };

  const handleDeletePartner = async (p: PoBatchPartnerOut) => {
    const label = p.third_party?.name || p.title;
    if (!window.confirm(`Hapus partner "${label}" dari PO batch ini?`)) return;

    const res = await deletePoBatchPartnerAction(p.id, batch.id);
    if (!res.success) {
      toast.error(res.error || "Gagal menghapus partner.");
      return;
    }
    toast.success("Partner dihapus dari PO batch.");
    await reloadPartners();
  };

  // Order Assignment Handlers
  const handleAssignOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartnerId || !selectedOrderIdToAssign) {
      toast.error("Pilih order terlebih dahulu.");
      return;
    }

    setIsAssigningOrder(true);
    try {
      const res = await createPoBatchPartnerOrderAction(
        {
          po_batch_partner_id: selectedPartnerId,
          order_id: selectedOrderIdToAssign,
        },
        batch.id
      );
      if (!res.success) {
        toast.error(res.error || "Gagal meng-assign order.");
        return;
      }
      toast.success("Order di-assign ke partner.");
      setSelectedOrderIdToAssign("");
      await loadPartnerDetail(selectedPartnerId);
    } finally {
      setIsAssigningOrder(false);
    }
  };

  const handleUnassignOrder = async (item: PoBatchPartnerOrderOut) => {
    const code = item.order?.code || item.order_id;
    if (!window.confirm(`Lepas order ${code} dari partner ini?`)) return;

    const res = await deletePoBatchPartnerOrderAction(item.id, batch.id);
    if (!res.success) {
      toast.error(res.error || "Gagal melepas order.");
      return;
    }
    toast.success(`Order ${code} dilepas.`);
    await loadPartnerDetail(selectedPartnerId);
  };

  // Payment Modal Handlers
  const openCreatePaymentModal = () => {
    const latestPayment = partnerPayments[0];
    setEditingPayment(null);
    setPayBankId(latestPayment?.bank_id || banks[0]?.id || "");
    setPayAccNumber(latestPayment?.bank_account_number || "");
    setPayAccName(latestPayment?.bank_account_name || "");
    setPayAmount("");
    setPayNote("");
    setPayImageUrl("");
    setIsPaymentModalOpen(true);
  };

  const openEditPaymentModal = (p: PoBatchPartnerPaymentOut) => {
    setEditingPayment(p);
    setPayBankId(p.bank_id || banks[0]?.id || "");
    setPayAccNumber(p.bank_account_number || "");
    setPayAccName(p.bank_account_name || "");
    setPayAmount(String(p.amount || ""));
    setPayNote(p.note || "");
    setPayImageUrl(p.url_image || "");
    setIsPaymentModalOpen(true);
  };

  const handleUploadProof = async (file: File) => {
    setIsUploadingImage(true);
    try {
      const processed = await compressPaymentProofImage(file);
      const fd = new FormData();
      fd.append("file", processed);
      const res = await uploadProductImageAction(fd);
      if (!res.success || !res.data?.url) {
        toast.error(res.error || "Gagal mengunggah bukti transfer.");
        return;
      }
      setPayImageUrl(res.data.url);
      toast.success("Bukti transfer berhasil diunggah.");
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartnerId) return;

    const amountNum = Number(payAmount.replace(/[^\d]/g, ""));
    if (!payBankId || !payAccNumber.trim() || !payAccName.trim() || amountNum <= 0) {
      toast.error("Lengkapi bank, rekening tujuan, dan nominal (> 0).");
      return;
    }

    setIsSavingPayment(true);
    try {
      const payload = {
        po_batch_partner_id: selectedPartnerId,
        bank_id: payBankId,
        bank_account_number: payAccNumber.trim(),
        bank_account_name: payAccName.trim(),
        amount: amountNum,
        note: payNote.trim(),
        url_image: payImageUrl.trim(),
      };

      const res = editingPayment
        ? await updatePoBatchPartnerPaymentAction(
            editingPayment.id,
            payload,
            batch.id
          )
        : await createPoBatchPartnerPaymentAction(payload, batch.id);

      if (!res.success) {
        toast.error(res.error || "Gagal menyimpan pembayaran partner.");
        return;
      }

      toast.success(
        editingPayment
          ? "Pembayaran partner diperbarui."
          : "Pembayaran partner dicatat."
      );
      setIsPaymentModalOpen(false);
      await loadPartnerDetail(selectedPartnerId);
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleDeletePayment = async (p: PoBatchPartnerPaymentOut) => {
    if (!window.confirm(`Hapus catatan pembayaran ${formatIDR(p.amount)}?`)) {
      return;
    }
    const res = await deletePoBatchPartnerPaymentAction(p.id, batch.id);
    if (!res.success) {
      toast.error(res.error || "Gagal menghapus pembayaran.");
      return;
    }
    toast.success("Pembayaran dihapus.");
    await loadPartnerDetail(selectedPartnerId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <Link
            href="/admin/po-batches"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Jadwal PO</span>
          </Link>
          <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
            <Handshake className="h-5 w-5 text-[#2323FF] dark:text-[#00F0FF]" />
            <span>Partner PO Batch: {batch.title}</span>
          </h1>
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Tutup PO: {formatDateWIB(batch.end_date)}</span>
            <span>•</span>
            <span>{batchOrders.length} order pada batch ini</span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreatePartnerModal}
          disabled={thirdParties.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Partner ke Batch</span>
        </button>
      </div>

      {/* Rekap Margin / Profit PO Batch */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Omzet Order Aktif ({batchSummary.activeOrdersCount})
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
            {formatIDR(batchSummary.totalRevenue)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Dibayar ke Partner ({partners.length})
          </p>
          <p className="mt-1 text-lg font-extrabold text-amber-700 dark:text-amber-400">
            {formatIDR(batchSummary.totalPartnerExpense)}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 shadow-2xs ${
            batchSummary.estimatedMargin >= 0
              ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20"
              : "border-red-200 bg-red-50/60 dark:border-red-900/50 dark:bg-red-950/20"
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Estimasi Margin Batch ({batchSummary.marginPercent}%)
          </p>
          <p
            className={`mt-1 text-lg font-extrabold ${
              batchSummary.estimatedMargin >= 0
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-red-700 dark:text-red-400"
            }`}
          >
            {formatIDR(batchSummary.estimatedMargin)}
          </p>
        </div>
      </div>

      {thirdParties.length === 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          Belum ada data Third Party. Silakan tambahkan dulu di{" "}
          <Link href="/admin/third-parties" className="font-semibold underline">
            Master Partner (Third Party)
          </Link>
          .
        </div>
      )}

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Partner List */}
        <div className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Partner Ditugaskan ({partners.length})
            </h2>

            {partners.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Belum ada partner di batch ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {partners.map((p) => {
                  const isActive = p.id === selectedPartnerId;
                  return (
                    <div
                      key={p.id}
                      onClick={() => void handleSelectPartner(p.id)}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        isActive
                          ? "border-slate-900 bg-slate-900/5 dark:border-[#00F0FF]/70 dark:bg-[#00F0FF]/5"
                          : "border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                            {p.third_party?.name || "Partner"}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-[#2323FF] dark:text-[#00F0FF]">
                            {p.title}
                          </p>
                        </div>

                        <div
                          className="flex shrink-0 items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => openEditPartnerModal(p)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                            title="Edit partner batch"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePartner(p)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                            title="Hapus partner dari batch"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {p.third_party?.phone && (
                        <p className="mt-1.5 flex items-center gap-1 font-mono text-[10px] text-slate-500">
                          <Phone className="h-3 w-3" />
                          {p.third_party.phone}
                        </p>
                      )}
                      <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        Dibayar: {formatIDR(partnerPaidMap[p.id] || 0)}
                      </p>
                      {p.notes && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                          {p.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Orders & Payments for Selected Partner */}
        <div className="lg:col-span-8">
          {!selectedPartner ? (
            <div className="flex h-full min-h-[260px] items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Pilih atau tambahkan partner untuk mengelola order dan pembayaran.
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    {selectedPartner.third_party?.name} —{" "}
                    <span className="font-semibold text-[#2323FF] dark:text-[#00F0FF]">
                      {selectedPartner.title}
                    </span>
                  </h2>
                  {selectedPartner.notes && (
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {selectedPartner.notes}
                    </p>
                  )}
                </div>

                {/* Tabs */}
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveTab("orders")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                      activeTab === "orders"
                        ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                        : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    }`}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>Order ({partnerOrders.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("payments")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                      activeTab === "payments"
                        ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-white"
                        : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    }`}
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    <span>Pembayaran ({partnerPayments.length})</span>
                  </button>
                </div>
              </div>

              {isLoadingDetail ? (
                <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memuat data partner...
                </div>
              ) : activeTab === "orders" ? (
                <div className="space-y-4">
                  {/* Summary Order Partner */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Total Nilai Order Ditangani ({partnerOrders.length})
                      </p>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {formatIDR(totalPartnerOrdersAmount)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Sudah Dibayarkan
                      </p>
                      <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {formatIDR(totalPartnerPaid)}
                      </p>
                    </div>
                  </div>

                  {/* Assign Order Form */}
                  <form
                    onSubmit={handleAssignOrder}
                    className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <select
                      value={selectedOrderIdToAssign}
                      onChange={(e) =>
                        setSelectedOrderIdToAssign(e.target.value)
                      }
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">
                        {unassignedBatchOrders.length === 0
                          ? "Semua order pada batch ini sudah di-assign"
                          : "-- Pilih Order dari Batch Ini --"}
                      </option>
                      {unassignedBatchOrders.map((ord) => (
                        <option key={ord.id} value={ord.id}>
                          {ord.code} — {ord.customer_name} (
                          {formatIDR(Number(ord.total_amount) || 0)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      disabled={
                        isAssigningOrder || !selectedOrderIdToAssign
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                    >
                      {isAssigningOrder ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Assign Order</span>
                    </button>
                  </form>

                  {/* Assigned Orders Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-2.5">Kode Order</th>
                          <th className="px-4 py-2.5">Customer</th>
                          <th className="px-4 py-2.5 text-right">Total</th>
                          <th className="px-4 py-2.5">Ditambahkan</th>
                          <th className="px-4 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {partnerOrders.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Belum ada order yang di-assign ke partner ini.
                            </td>
                          </tr>
                        ) : (
                          partnerOrders.map((po) => (
                            <tr key={po.id}>
                              <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">
                                <Link
                                  href={`/admin/orders/${po.order_id}`}
                                  className="inline-flex items-center gap-1 hover:underline"
                                >
                                  <span>{po.order?.code || po.order_id}</span>
                                  <ExternalLink className="h-3 w-3 text-slate-400" />
                                </Link>
                              </td>
                              <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                                {po.order?.customer_name || "-"}
                              </td>
                              <td className="px-4 py-2.5 text-right font-semibold text-slate-900 dark:text-slate-100">
                                {formatIDR(Number(po.order?.total_amount) || 0)}
                              </td>
                              <td className="px-4 py-2.5 text-[11px] text-slate-500">
                                {formatDateWIB(po.created_at)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => void handleUnassignOrder(po)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Lepas</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Summary + Add Payment */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Total Dibayarkan ke Partner
                      </p>
                      <p className="text-base font-extrabold text-slate-900 dark:text-white">
                        {formatIDR(totalPartnerPaid)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreatePaymentModal}
                      disabled={banks.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Catat Pembayaran</span>
                    </button>
                  </div>

                  {/* Payments Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                        <tr>
                          <th className="px-4 py-2.5">Rekening Tujuan</th>
                          <th className="px-4 py-2.5 text-right">Nominal</th>
                          <th className="px-4 py-2.5">Catatan</th>
                          <th className="px-4 py-2.5">Bukti</th>
                          <th className="px-4 py-2.5">Tanggal</th>
                          <th className="px-4 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {partnerPayments.length === 0 ? (
                          <tr>
                            <td
                              colSpan={6}
                              className="px-4 py-8 text-center text-slate-500"
                            >
                              Belum ada catatan pembayaran ke partner ini.
                            </td>
                          </tr>
                        ) : (
                          partnerPayments.map((pay) => (
                            <tr key={pay.id}>
                              <td className="px-4 py-2.5">
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {pay.bank?.bank_code ||
                                    pay.bank?.bank_name ||
                                    "Bank"}{" "}
                                  •{" "}
                                  <span className="font-mono">
                                    {pay.bank_account_number}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  a.n. {pay.bank_account_name}
                                </p>
                              </td>
                              <td className="px-4 py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400">
                                {formatIDR(Number(pay.amount) || 0)}
                              </td>
                              <td className="max-w-xs px-4 py-2.5 text-slate-600 dark:text-slate-300">
                                {pay.note || "-"}
                              </td>
                              <td className="px-4 py-2.5">
                                {pay.url_image ? (
                                  <a
                                    href={pay.url_image}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-[#2323FF] hover:underline dark:text-[#00F0FF]"
                                  >
                                    <span>Lihat</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-slate-500">
                                {formatDateWIB(pay.created_at)}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditPaymentModal(pay)}
                                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                    title="Edit pembayaran"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeletePayment(pay)}
                                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                                    title="Hapus pembayaran"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal Add / Edit Partner on Batch */}
      {isPartnerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingPartner
                  ? "Edit Partner Batch"
                  : "Tambah Partner ke PO Batch"}
              </h3>
              <button
                type="button"
                onClick={() => setIsPartnerModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePartner}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Pilih Partner (Third Party) *
                </label>
                <select
                  required
                  value={formThirdPartyId}
                  onChange={(e) => setFormThirdPartyId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">-- Pilih Partner --</option>
                  {thirdParties.map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.name} {tp.phone ? `(${tp.phone})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Judul Tugas / Peran *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Jastiper + Shipper Utama"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Catatan
                </label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Contoh: Jalur HK — potong max 3 hari"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPartnerModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPartner}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {isSavingPartner && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Add / Edit Payment */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingPayment
                  ? "Edit Pembayaran Partner"
                  : "Catat Pembayaran ke Partner"}
              </h3>
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSavePayment}
              className="mt-4 space-y-3 text-xs"
            >
              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Bank Tujuan *
                </label>
                <select
                  required
                  value={payBankId}
                  onChange={(e) => setPayBankId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">-- Pilih Bank --</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bank_code} — {b.bank_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    No. Rekening *
                  </label>
                  <input
                    type="text"
                    required
                    value={payAccNumber}
                    onChange={(e) => setPayAccNumber(e.target.value)}
                    placeholder="8001234567"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    Atas Nama *
                  </label>
                  <input
                    type="text"
                    required
                    value={payAccName}
                    onChange={(e) => setPayAccName(e.target.value)}
                    placeholder="Nama pemilik rekening"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Nominal Transfer (IDR) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="50000"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Catatan
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="Contoh: DP batch HK"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                  Bukti Transfer (Opsional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={payImageUrl}
                    onChange={(e) => setPayImageUrl(e.target.value)}
                    placeholder="https://... atau upload file"
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {isUploadingImage ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={isUploadingImage}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadProof(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPayment || isUploadingImage}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
                >
                  {isSavingPayment && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
