import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import Link from "next/link";
import { AlertCircle, ShieldAlert } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import { listBanksAction } from "@/app/actions/order-payments";
import {
  listPoBatchPartnerOrdersAction,
  listPoBatchPartnerPaymentsAction,
  listPoBatchPartnersAction,
} from "@/app/actions/po-batch-partners";
import {
  getPoBatchAction,
  listAllPoBatchOrdersAction,
} from "@/app/actions/po-batches";
import { listThirdPartiesAction } from "@/app/actions/third-parties";
import AdminPoBatchPartnersManager from "@/components/organisms/AdminPoBatchPartnersManager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPoBatchPartnersPage({
  params,
}: {
  params: { id: string };
}) {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  if (!isSuperAdmin) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Akses Dibatasi</p>
            <p className="mt-0.5 text-xs">
              Manajemen Partner PO Batch hanya dapat diakses oleh role{" "}
              <span className="font-mono font-semibold">superadmin</span>.
            </p>
          </div>
        </div>
        <Link
          href="/admin/po-batches"
          className="inline-block text-xs font-semibold text-slate-700 underline dark:text-slate-300"
        >
          Kembali ke Jadwal PO
        </Link>
      </div>
    );
  }

  const [batchRes, partnersRes, thirdPartiesRes, batchOrdersRes, banksRes] =
    await Promise.all([
      getPoBatchAction(params.id),
      listPoBatchPartnersAction(params.id),
      listThirdPartiesAction(),
      listAllPoBatchOrdersAction(params.id),
      listBanksAction(),
    ]);

  if (!batchRes.success || !batchRes.data) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          <div>
            <p className="font-semibold">PO Batch Tidak Ditemukan</p>
            <p className="mt-0.5 text-xs">
              {batchRes.error || "Gagal memuat detail PO batch."}
            </p>
          </div>
        </div>
        <Link
          href="/admin/po-batches"
          className="inline-block text-xs font-semibold text-slate-700 underline dark:text-slate-300"
        >
          Kembali ke Jadwal PO
        </Link>
      </div>
    );
  }

  const partners = partnersRes.data || [];
  const firstPartnerId = partners[0]?.id || "";

  const [initialOrdersRes, allPartnerPaymentsRes] = partners.length
    ? await Promise.all([
        listPoBatchPartnerOrdersAction(firstPartnerId),
        Promise.all(partners.map((p) => listPoBatchPartnerPaymentsAction(p.id))),
      ])
    : [null, []];

  const initialPartnerPaidMap: Record<string, number> = {};
  partners.forEach((p, idx) => {
    const list = allPartnerPaymentsRes[idx]?.data || [];
    initialPartnerPaidMap[p.id] = list.reduce(
      (sum, pay) => sum + (Number(pay.amount) || 0),
      0
    );
  });
  const initialPartnerPayments = allPartnerPaymentsRes[0]?.data || [];

  return (
    <AdminPoBatchPartnersManager
      batch={batchRes.data}
      initialPartners={partners}
      thirdParties={thirdPartiesRes.data || []}
      batchOrders={batchOrdersRes.data || []}
      banks={banksRes.data || []}
      initialSelectedPartnerId={firstPartnerId}
      initialPartnerOrders={initialOrdersRes?.data || []}
      initialPartnerPayments={initialPartnerPayments}
      initialPartnerPaidMap={initialPartnerPaidMap}
    />
  );
}
