import React from "react";
import { unstable_noStore as noStore } from "next/cache";
import { ShieldAlert } from "lucide-react";
import { getAdminSession } from "@/app/actions/auth";
import {
  listPoBatchPartnerPaymentsAction,
  listPoBatchPartnersAction,
} from "@/app/actions/po-batch-partners";
import {
  listAllPoBatchOrdersAction,
  listPoBatchesAction,
} from "@/app/actions/po-batches";
import AdminPoBatchReports, {
  type PoBatchReportRow,
} from "@/components/organisms/AdminPoBatchReports";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPoBatchReportsPage() {
  noStore();
  const session = await getAdminSession();
  const isSuperAdmin = session?.user?.role === "superadmin";

  if (!isSuperAdmin) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-semibold">Akses Dibatasi</p>
          <p className="mt-0.5 text-xs">
            Laporan Margin PO Batch hanya dapat diakses oleh role{" "}
            <span className="font-mono font-semibold">superadmin</span>.
          </p>
        </div>
      </div>
    );
  }

  const [batchesRes, partnersRes, paymentsRes] = await Promise.all([
    listPoBatchesAction({ page: 1, per_page: 50 }),
    listPoBatchPartnersAction(),
    listPoBatchPartnerPaymentsAction(),
  ]);

  const batches = batchesRes.data?.items || [];
  const batchOrdersList = await Promise.all(
    batches.map((b) => listAllPoBatchOrdersAction(b.id))
  );

  const paidByPartnerId = new Map<string, number>();
  for (const pay of paymentsRes.data || []) {
    paidByPartnerId.set(
      pay.po_batch_partner_id,
      (paidByPartnerId.get(pay.po_batch_partner_id) || 0) +
        (Number(pay.amount) || 0)
    );
  }

  const partnersByBatchId = new Map<
    string,
    { name: string; title: string; paid: number }[]
  >();
  for (const p of partnersRes.data || []) {
    const arr = partnersByBatchId.get(p.po_batch_id) || [];
    arr.push({
      name: p.third_party?.name || p.title,
      title: p.title,
      paid: paidByPartnerId.get(p.id) || 0,
    });
    partnersByBatchId.set(p.po_batch_id, arr);
  }

  const rows: PoBatchReportRow[] = batches.map((batch, idx) => {
    const orders = batchOrdersList[idx]?.data || [];
    const activeOrders = orders.filter((o) => !o.is_voided);
    const totalRevenue = activeOrders.reduce(
      (sum, o) => sum + (Number(o.total_amount) || 0),
      0
    );
    const partners = partnersByBatchId.get(batch.id) || [];
    const totalPaid = partners.reduce((sum, p) => sum + p.paid, 0);
    return {
      batch,
      activeOrdersCount: activeOrders.length,
      totalRevenue,
      totalPaid,
      partners,
    };
  });

  return <AdminPoBatchReports rows={rows} />;
}
