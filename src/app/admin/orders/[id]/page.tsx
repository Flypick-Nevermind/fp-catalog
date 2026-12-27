import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import {
  listAdminOrderPaymentReversalsAction,
  listAdminOrderPaymentsAction,
  listBankAccountsAction,
  listBanksAction,
  listOrderPaymentTypesAction,
} from "@/app/actions/order-payments";
import { getOrderDetailAction } from "@/app/actions/orders";
import { listOrderStatusesAction } from "@/app/actions/order-statuses";
import {
  listPoBatchPartnerOrdersAction,
  listPoBatchPartnersAction,
} from "@/app/actions/po-batch-partners";
import { listPoBatchesAction } from "@/app/actions/po-batches";
import AdminOrderDetail from "@/components/organisms/AdminOrderDetail";
import { fetchPublicActiveYuanRate } from "@/lib/public-api";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrderDetailPage({
  params,
}: {
  params: { id: string };
}) {
  noStore();
  const [session, orderRes, statusesRes, batchesRes, activeYuanRate] =
    await Promise.all([
      getAdminSession(),
      getOrderDetailAction(params.id),
      listOrderStatusesAction(),
      listPoBatchesAction({ page: 1, per_page: 100 }),
      fetchPublicActiveYuanRate(),
    ]);

  if (!orderRes.success || !orderRes.data) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="font-semibold">Order Tidak Ditemukan</p>
            <p className="mt-0.5 text-xs">
              {orderRes.error || "Gagal memuat detail order."}
            </p>
          </div>
        </div>
        <Link
          href="/admin/orders"
          className="inline-block text-xs font-semibold text-slate-700 underline dark:text-slate-300"
        >
          Kembali ke Daftar Order
        </Link>
      </div>
    );
  }

  const isSuperAdmin = session?.user?.role === "superadmin";

  const [
    paymentsRes,
    reversalsRes,
    paymentTypesRes,
    bankAccountsRes,
    banksRes,
    batchPartnersRes,
    partnerOrdersRes,
  ] = isSuperAdmin
    ? await Promise.all([
        listAdminOrderPaymentsAction({ order_id: orderRes.data.id }),
        listAdminOrderPaymentReversalsAction(orderRes.data.id),
        listOrderPaymentTypesAction(),
        listBankAccountsAction(),
        listBanksAction(),
        orderRes.data.batch_id
          ? listPoBatchPartnersAction(orderRes.data.batch_id)
          : Promise.resolve(null),
        orderRes.data.batch_id
          ? listPoBatchPartnerOrdersAction()
          : Promise.resolve(null),
      ])
    : [null, null, null, null, null, null, null];

  let assignedPartner: {
    partnerId: string;
    partnerName: string;
    title: string;
    batchId: string;
  } | null = null;

  if (
    isSuperAdmin &&
    orderRes.data.batch_id &&
    batchPartnersRes?.success &&
    partnerOrdersRes?.success
  ) {
    const partnerMap = new Map(
      (batchPartnersRes.data || []).map((p) => [p.id, p])
    );
    const matchedOrderLink = (partnerOrdersRes.data || []).find(
      (po) =>
        po.order_id === orderRes.data!.id &&
        partnerMap.has(po.po_batch_partner_id)
    );
    if (matchedOrderLink) {
      const p = partnerMap.get(matchedOrderLink.po_batch_partner_id)!;
      assignedPartner = {
        partnerId: p.id,
        partnerName: p.third_party?.name || "Partner",
        title: p.title,
        batchId: orderRes.data.batch_id,
      };
    }
  }

  return (
    <AdminOrderDetail
      key={orderRes.data.id}
      order={orderRes.data}
      statuses={statusesRes.data || []}
      poBatches={batchesRes.data?.items || []}
      activeYuanRate={activeYuanRate}
      isSuperAdmin={isSuperAdmin}
      initialPayments={paymentsRes?.data || []}
      initialReversals={reversalsRes?.data || []}
      paymentTypes={paymentTypesRes?.data || []}
      bankAccounts={bankAccountsRes?.data || []}
      banks={banksRes?.data || []}
      assignedPartner={assignedPartner}
    />
  );
}
