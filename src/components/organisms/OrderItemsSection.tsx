"use client";

import React, { useMemo, useState } from "react";
import { ExternalLink, Loader2, Plus, RotateCcw } from "lucide-react";
import { toast } from "react-toastify";
import {
  OrderItemOut,
  addOrderItemAction,
  reverseOrderItemAction,
} from "@/app/actions/orders";
import Badge from "@/components/atoms/Badge";
import {
  calculateItemRemainingMap,
  isSafeHttpUrl,
} from "@/lib/order-utils";
import { formatIDR } from "@/lib/utils";

interface OrderItemsSectionProps {
  orderId: string;
  items: OrderItemOut[];
  isVoided: boolean;
  onUpdated: () => Promise<void>;
}

export default function OrderItemsSection({
  orderId,
  items,
  isVoided,
  onUpdated,
}: OrderItemsSectionProps) {
  const [showAddItem, setShowAddItem] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("0");
  const [itemLink, setItemLink] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [isAddingItem, setIsAddingItem] = useState(false);

  const [reversingItem, setReversingItem] = useState<OrderItemOut | null>(null);
  const [reverseQty, setReverseQty] = useState("");
  const [isReversingItem, setIsReversingItem] = useState(false);

  const itemRemainingMap = useMemo(
    () => calculateItemRemainingMap(items),
    [items]
  );

  const reversingMaxQty = reversingItem
    ? itemRemainingMap.get(reversingItem.id) ?? 0
    : 0;

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAddingItem) return;
    setIsAddingItem(true);
    try {
      const res = await addOrderItemAction(orderId, {
        name: itemName,
        qty: Number(itemQty),
        unit_price: Number(itemPrice),
        link: itemLink,
        line_notes: itemNotes,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal menambahkan item.");
        return;
      }

      toast.success("Item berhasil ditambahkan.");
      setItemName("");
      setItemQty("1");
      setItemPrice("0");
      setItemLink("");
      setItemNotes("");
      setShowAddItem(false);
      await onUpdated();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsAddingItem(false);
    }
  };

  const handleConfirmReverseItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingItem || isReversingItem) return;

    const maxQty = itemRemainingMap.get(reversingItem.id) ?? 0;
    const qtyNum = Math.trunc(Number(reverseQty));
    if (!Number.isFinite(qtyNum) || qtyNum <= 0 || qtyNum > maxQty) {
      toast.error(`Qty reversal harus antara 1 dan ${maxQty}.`);
      return;
    }

    setIsReversingItem(true);
    try {
      const res = await reverseOrderItemAction(orderId, {
        reverses_item_id: reversingItem.id,
        qty: qtyNum,
      });

      if (!res.success) {
        toast.error(res.error || "Gagal melakukan reversal item.");
        return;
      }

      toast.success(`Reversal ${qtyNum}x "${reversingItem.name}" berhasil dicatat.`);
      setReversingItem(null);
      setReverseQty("");
      await onUpdated();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setIsReversingItem(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Line Item ({items.length})
        </h2>
        {!isVoided && (
          <button
            type="button"
            onClick={() => setShowAddItem((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Item</span>
          </button>
        )}
      </div>

      {showAddItem && !isVoided && (
        <form
          onSubmit={handleAddItem}
          className="border-b border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-800/40"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Nama item *"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <input
                type="number"
                min={1}
                step={1}
                required
                value={itemQty}
                onChange={(e) => setItemQty(e.target.value)}
                placeholder="Qty"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-5">
              <input
                type="number"
                min={0}
                step={1}
                required
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="Harga satuan IDR"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-6">
              <input
                type="url"
                value={itemLink}
                onChange={(e) => setItemLink(e.target.value)}
                placeholder="Link produk (opsional)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-6">
              <input
                type="text"
                value={itemNotes}
                onChange={(e) => setItemNotes(e.target.value)}
                placeholder="Catatan item (opsional)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="submit"
              disabled={isAddingItem}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isAddingItem && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Simpan Item</span>
            </button>
            <button
              type="button"
              disabled={isAddingItem}
              onClick={() => setShowAddItem(false)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {reversingItem && !isVoided && reversingMaxQty > 0 && (
        <form
          onSubmit={handleConfirmReverseItem}
          className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/70 px-5 py-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/30"
        >
          <div>
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              Reversal Item: {reversingItem.name}
            </span>
            <span className="ml-2 text-amber-700 dark:text-amber-300">
              (Maks: {reversingMaxQty} pcs)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={reversingMaxQty}
              step={1}
              required
              value={reverseQty}
              onChange={(e) => setReverseQty(e.target.value)}
              className="w-24 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs dark:border-amber-800 dark:bg-slate-900"
            />
            <button
              type="submit"
              disabled={isReversingItem}
              className="rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isReversingItem ? "Memproses..." : "Kirim Reversal"}
            </button>
            <button
              type="button"
              disabled={isReversingItem}
              onClick={() => setReversingItem(null)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5">Item</th>
              <th className="px-4 py-2.5 text-right">Qty</th>
              <th className="px-4 py-2.5 text-right">Harga Satuan</th>
              <th className="px-4 py-2.5 text-right">Subtotal</th>
              {!isVoided && <th className="px-4 py-2.5 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={isVoided ? 4 : 5}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  Tidak ada data item.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const isReversal = item.line_type === "reversal" || item.qty < 0;
                const sub = item.subtotal ?? item.qty * item.unit_price;
                const remaining = itemRemainingMap.get(item.id) ?? 0;

                return (
                  <tr
                    key={item.id}
                    className={
                      isReversal
                        ? "bg-amber-50/50 dark:bg-amber-950/20"
                        : undefined
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </span>
                        {isReversal && (
                          <Badge variant="warning" className="text-[10px] font-bold">
                            REVERSAL
                          </Badge>
                        )}
                      </div>
                      {item.line_notes && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {item.line_notes}
                        </p>
                      )}
                      {item.link && isSafeHttpUrl(item.link) && (
                        <a
                          href={item.link.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                        >
                          <span>Link Referensi</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        isReversal ? "text-red-600 dark:text-red-400" : ""
                      }`}
                    >
                      {item.qty}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatIDR(item.unit_price)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold ${
                        sub < 0 ? "text-red-600 dark:text-red-400" : ""
                      }`}
                    >
                      {formatIDR(sub)}
                    </td>
                    {!isVoided && (
                      <td className="px-4 py-3 text-right">
                        {!isReversal && remaining > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setReversingItem(item);
                              setReverseQty(String(remaining));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reversal</span>
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
