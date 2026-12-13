import { redirect } from "next/navigation";
import { Receipt } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { sanitizePaymentOrder } from "@/lib/payment-gateway";
import { AdminPaymentsClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "payments:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const [orderDocs, webhookCount] = await Promise.all([
    db.collection("payment_orders").find({}).sort({ createdAt: -1 }).limit(80).toArray(),
    db.collection("payment_webhooks").countDocuments({}),
  ]);

  const orders = orderDocs.map(sanitizePaymentOrder);
  const verifiedTotal = orders
    .filter((o) => o.status === "verified")
    .reduce((acc, o) => acc + (o.amountInr || 0), 0);
  const refundedTotal = orders
    .filter((o) => o.status === "refunded")
    .reduce((acc, o) => acc + (o.amountInr || 0), 0);

  const pendingUtrCount = orders.filter((o) => o.status === "utr_submitted").length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Receipt className="w-6 h-6 text-sky-400" />
          UPI Payment Reports, UTR Approvals & Refunds
        </h1>
        <p className="text-xs text-slate-400">
          Approve player-submitted 12-digit UTRs, monitor verified UPI orders & process refunds (100% isolated from Game Wallet)
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-royal-900 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Verified Revenue</p>
          <p className="text-2xl font-black text-emerald-300">₹{verifiedTotal}</p>
        </div>
        <div className="rounded-2xl bg-royal-900 border border-sky-400/35 p-4">
          <p className="text-xs text-slate-400">Pending UTR Approval</p>
          <p className="text-2xl font-black text-sky-300">{pendingUtrCount}</p>
        </div>
        <div className="rounded-2xl bg-royal-900 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Refunded Total</p>
          <p className="text-2xl font-black text-amber-300">₹{refundedTotal}</p>
        </div>
        <div className="rounded-2xl bg-royal-900 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Verified Webhooks</p>
          <p className="text-2xl font-black text-white">{webhookCount}</p>
        </div>
      </div>

      <AdminPaymentsClient orders={orders} canRefund={hasPermission(admin, "payments:refund")} />
    </div>
  );
}
