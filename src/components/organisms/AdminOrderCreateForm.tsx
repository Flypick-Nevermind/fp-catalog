"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { createOrderAction } from "@/app/actions/orders";
import { OrderStatusItem } from "@/app/actions/order-statuses";
import { AdminUserItem } from "@/app/actions/users";
import OrderCatalogPickerModal, {
  type CatalogPickerSelection,
} from "@/components/molecules/OrderCatalogPickerModal";
import OrderItemPriceFields from "@/components/molecules/OrderItemPriceFields";
import {
  EXTERNAL_COST_PRESETS,
  estimateIdrFromYuan,
  type OrderItemPricingMode,
} from "@/lib/order-utils";
import { formatBatchEndDateID, type PoBatchOut } from "@/lib/po-batch";
import { formatIDR } from "@/lib/utils";

interface DraftItemRow {
  key: string;
  name: string;
  link: string;
  line_notes: string;
  qty: string;
  pricing_mode: OrderItemPricingMode;
  unit_price: string;
  yuan_price: string;
}

interface DraftExternalRow {
  key: string;
  deskripsi: string;
  price: string;
}

interface AdminOrderCreateFormProps {
  statuses: OrderStatusItem[];
  adminUsers: AdminUserItem[];
  poBatches?: PoBatchOut[];
  activeYuanRate?: number | null;
  isSuperAdmin: boolean;
  currentUserLabel: string;
}

export default function AdminOrderCreateForm({
  statuses,
  adminUsers,
  poBatches = [],
  activeYuanRate = null,
  isSuperAdmin,
  currentUserLabel,
}: AdminOrderCreateFormProps) {
  const router = useRouter();
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [picId, setPicId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [initialStatus, setInitialStatus] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pickerRowKey, setPickerRowKey] = useState<string | null>(null);
  const rowSeqRef = useRef(2);
  const hasValidRate =
    typeof activeYuanRate === "number" &&
    Number.isFinite(activeYuanRate) &&
    activeYuanRate > 0;
  const defaultStatus = useMemo(
    () => statuses.find((s) => s.is_default) || statuses[0] || null,
    [statuses]
  );

  const [items, setItems] = useState<DraftItemRow[]>([
    {
      key: "item-1",
      name: "",
      link: "",
      line_notes: "",
      qty: "1",
      pricing_mode: "cny",
      unit_price: "0",
      yuan_price: "",
    },
  ]);

  const [externals, setExternals] = useState<DraftExternalRow[]>([]);

  const resolveRowUnitPrice = (row: DraftItemRow): number => {
    if (row.pricing_mode === "cny") {
      return estimateIdrFromYuan(Number(row.yuan_price), activeYuanRate);
    }
    return Math.max(0, Math.trunc(Number(row.unit_price) || 0));
  };

  const itemsTotal = useMemo(() => {
    return items.reduce((sum, row) => {
      const q = Math.max(0, Math.trunc(Number(row.qty) || 0));
      const p =
        row.pricing_mode === "cny"
          ? estimateIdrFromYuan(Number(row.yuan_price), activeYuanRate)
          : Math.max(0, Math.trunc(Number(row.unit_price) || 0));
      return sum + q * p;
    }, 0);
  }, [items, activeYuanRate]);

  const externalTotal = useMemo(() => {
    return externals.reduce((sum, row) => {
      const p = Math.max(0, Math.trunc(Number(row.price) || 0));
      return sum + p;
    }, 0);
  }, [externals]);

  const grandTotal = itemsTotal + externalTotal;

  const addItemRow = () => {
    const seq = rowSeqRef.current++;
    setItems((prev) => [
      ...prev,
      {
        key: `item-${seq}`,
        name: "",
        link: "",
        line_notes: "",
        qty: "1",
        pricing_mode: "cny",
        unit_price: "0",
        yuan_price: "",
      },
    ]);
  };

  const removeItemRow = (key: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((r) => r.key !== key));
  };

  const updateItemRow = (
    key: string,
    field: keyof Omit<DraftItemRow, "key">,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((r) => (r.key === key ? { ...r, [field]: value } : r))
    );
  };

  const handleApplyCatalogPick = (picked: CatalogPickerSelection) => {
    if (!pickerRowKey) return;
    setItems((prev) =>
      prev.map((r) =>
        r.key === pickerRowKey
          ? {
              ...r,
              pricing_mode: "idr",
              name: picked.name,
              unit_price: String(picked.unitPrice),
              yuan_price: "",
              link: picked.link,
            }
          : r
      )
    );
    setPickerRowKey(null);
  };

  const addExternalRow = () => {
    const seq = rowSeqRef.current++;
    setExternals((prev) => [
      ...prev,
      {
        key: `ext-${seq}`,
        deskripsi: "",
        price: "0",
      },
    ]);
  };

  const removeExternalRow = (key: string) => {
    setExternals((prev) => prev.filter((r) => r.key !== key));
  };

  const updateExternalRow = (
    key: string,
    field: keyof Omit<DraftExternalRow, "key">,
    value: string
  ) => {
    setExternals((prev) =>
      prev.map((r) => (r.key === key ? { ...r, [field]: value } : r))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const hasCnyItem = items.some((r) => r.pricing_mode === "cny");
    if (hasCnyItem && !hasValidRate) {
      toast.error(
        "Kurs Yuan aktif belum tersedia. Atur kurs di /admin/yuan-rates atau gunakan mode IDR."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await createOrderAction({
        batch_id: batchId || undefined,
        customer_name: customerName,
        customer_phone: customerPhone,
        pic_id: isSuperAdmin ? picId || undefined : undefined,
        initial_status: initialStatus || undefined,
        notes,
        items: items.map((r) => ({
          name: r.name,
          link: r.link,
          line_notes: r.line_notes,
          qty: Number(r.qty),
          pricing_mode: r.pricing_mode,
          ...(r.pricing_mode === "cny"
            ? { yuan_price: Number(r.yuan_price) }
            : { unit_price: Number(r.unit_price) }),
        })),
        external_costs: externals.map((r) => ({
          deskripsi: r.deskripsi,
          price: Number(r.price),
        })),
      });

      if (!res.success || !res.data) {
        toast.error(res.error || "Gagal membuat order.");
        setIsSubmitting(false);
        return;
      }

      toast.success(`Order ${res.data.code || ""} berhasil dibuat.`);
      router.push(res.data.id ? `/admin/orders/${res.data.id}` : "/admin/orders");
    } catch {
      toast.error("Gagal terhubung ke server.");
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Order</span>
        </Link>
      </div>

      {/* Customer & PIC */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-sm font-bold text-slate-900 dark:text-slate-100">
          Informasi Customer &amp; PIC
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Nama Customer <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="mis. Budi Santoso"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              No. Telepon / WhatsApp <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="mis. 08123456789"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              PIC Order
            </label>
            {isSuperAdmin ? (
              <select
                value={picId}
                onChange={(e) => setPicId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="">Otomatis (Diri Sendiri)</option>
                {adminUsers
                  .filter((u) => u.is_active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.display_name} ({u.email})
                    </option>
                  ))}
              </select>
            ) : (
              <input
                type="text"
                disabled
                value={currentUserLabel}
                className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Status Awal
            </label>
            <select
              value={initialStatus}
              onChange={(e) => setInitialStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">
                {defaultStatus
                  ? `Default (${defaultStatus.name})`
                  : "Default (Urutan Pertama)"}
              </option>
              {statuses.map((s) => (
                <option key={s.id} value={s.code}>
                  {s.name} ({s.code}){s.is_default ? " — Default" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              PO Batch (Opsional)
            </label>
            <select
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Tanpa PO Batch</option>
              {poBatches.map((b) => {
                const closeLabel = formatBatchEndDateID(b.end_date);
                return (
                  <option key={b.id} value={b.id}>
                    {b.title}
                    {closeLabel ? ` — Tutup ${closeLabel}` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Catatan Order (Opsional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan untuk order ini..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Daftar Item ({items.length})
            </h2>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                hasValidRate
                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                  : "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
              }`}
            >
              {hasValidRate
                ? `Kurs Aktif: 1 CNY = ${formatIDR(activeYuanRate!)}`
                : "Kurs Yuan Aktif Belum Tersedia"}
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {items.map((row, idx) => {
            const rowSub =
              Math.max(0, Math.trunc(Number(row.qty) || 0)) *
              resolveRowUnitPrice(row);
            return (
              <div
                key={row.key}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-800/30"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Item #{idx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Subtotal: {formatIDR(rowSub)}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItemRow(row.key)}
                        className="text-red-500 hover:text-red-700"
                        title="Hapus baris"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Nama Item <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={row.name}
                      onChange={(e) =>
                        updateItemRow(row.key, "name", e.target.value)
                      }
                      placeholder="Nama produk / barang"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Qty <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      required
                      value={row.qty}
                      onChange={(e) =>
                        updateItemRow(row.key, "qty", e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <OrderItemPriceFields
                    pricingMode={row.pricing_mode}
                    yuanPrice={row.yuan_price}
                    unitPrice={row.unit_price}
                    activeYuanRate={activeYuanRate}
                    onChangePricingMode={(mode) =>
                      updateItemRow(row.key, "pricing_mode", mode)
                    }
                    onChangeYuanPrice={(val) =>
                      updateItemRow(row.key, "yuan_price", val)
                    }
                    onChangeUnitPrice={(val) =>
                      updateItemRow(row.key, "unit_price", val)
                    }
                    onOpenCatalogPicker={() => setPickerRowKey(row.key)}
                  />

                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Link Referensi Produk (Opsional)
                    </label>
                    <input
                      type="url"
                      value={row.link}
                      onChange={(e) =>
                        updateItemRow(row.key, "link", e.target.value)
                      }
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      Catatan Item (Opsional)
                    </label>
                    <input
                      type="text"
                      value={row.line_notes}
                      onChange={(e) =>
                        updateItemRow(row.key, "line_notes", e.target.value)
                      }
                      placeholder="Warna, ukuran, varian..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addItemRow}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-slate-900 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-200 dark:hover:border-slate-500 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Item</span>
        </button>
      </div>

      {/* External Costs */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Biaya External / Ongkir — Pembayaran 2 ({externals.length})
            </h2>
            <p className="text-[11px] text-slate-500">
              Opsional — ongkir China–Indonesia, packing, dll. (bisa ditambah menyusul setelah barang tiba).
            </p>
          </div>
          <button
            type="button"
            onClick={addExternalRow}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Biaya</span>
          </button>
        </div>

        {externals.length > 0 && (
          <div className="space-y-3">
            {externals.map((row) => (
              <div
                key={row.key}
                className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/30"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium text-slate-500">
                    Pilih cepat:
                  </span>
                  {EXTERNAL_COST_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateExternalRow(row.key, "deskripsi", preset)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 transition hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <input
                      type="text"
                      required
                      value={row.deskripsi}
                      onChange={(e) =>
                        updateExternalRow(row.key, "deskripsi", e.target.value)
                      }
                      placeholder="Deskripsi biaya (mis. Ongkir China - Indonesia)"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                <div className="sm:col-span-4">
                  <input
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={row.price}
                    onChange={(e) =>
                      updateExternalRow(row.key, "price", e.target.value)
                    }
                    placeholder="Nominal IDR"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                  <div className="flex items-center justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeExternalRow(row.key)}
                      className="text-red-500 hover:text-red-700"
                      title="Hapus biaya"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Summary & Submit */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1 text-xs">
          <div className="text-slate-500">
            Pembayaran 1 (Barang):{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatIDR(itemsTotal)}
            </span>{" "}
            • Pembayaran 2 (Ongkir/Ext):{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatIDR(externalTotal)}
            </span>
          </div>
          <div className="text-base font-bold text-slate-900 dark:text-white">
            Total Order: {formatIDR(grandTotal)}
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
        >
          {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>Simpan Order</span>
        </button>
      </div>
      <OrderCatalogPickerModal
        isOpen={Boolean(pickerRowKey)}
        onClose={() => setPickerRowKey(null)}
        onSelectItem={handleApplyCatalogPick}
      />
    </form>
  );
}
