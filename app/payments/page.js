import Link from "next/link";
import { redirect } from "next/navigation";
import { Crown, Receipt, ShieldCheck, ShoppingBag } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { sanitizePaymentOrder } from "@/lib/payment-gateway";

export const dynamic = "force-dynamic";

export default async function PaymentsWalletPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = await getDb();
  const [orderDocs, subDocs] = await Promise.all([
    db.collection("payment_orders").find({ userId: user.id }).sort({ createdAt: -1 }).limit(50).toArray(),
    db.collection("subscriptions").find({ userId: user.id }).sort({ createdAt: -1 }).limit(10).toArray(),
  ]);

  const orders = orderDocs.map(sanitizePaymentOrder);
  const totalVerifiedInr = orders
    .filter((o) => o.status === "verified")
    .reduce((acc, o) => acc + (o.amountInr || 0), 0);

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] uppercase tracking-widest font-black px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
            Wallet B • Isolated UPI Payment Wallet
          </span>
          <h1 className="text-2xl font-black text-white mt-1 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-sky-400" />
            Payment Wallet & UPI Orders
          </h1>
        </div>
        <Link
          href="/store"
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-black text-xs flex items-center gap-1.5"
        >
          <ShoppingBag className="w-4 h-4" />
          Visit Premium Store
        </Link>
      </div>

      {/* Isolation Banner */}
      <div className="rounded-2xl bg-sky-500/10 border border-sky-400/30 p-4 flex items-start gap-3 text-xs text-sky-100">
        <ShieldCheck className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
        <p>
          <strong>Strict Financial Separation:</strong> Payment Wallet tracks verified UPI digital
          purchases (skins, themes, VIP subscriptions) and refunds only. UPI transactions{" "}
          <strong>never fund</strong> the free demo-coin{" "}
          <Link href="/wallet" className="text-gold-300 font-bold underline">
            Game Wallet
          </Link>
          .
        </p>
      </div>

      {/* Summary & VIP Status */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-royal-900 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Verified Store Spend</p>
          <p className="text-2xl font-black text-white mt-1">₹{totalVerifiedInr}</p>
        </div>
        <div className="rounded-2xl bg-royal-900 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Total UPI Orders</p>
          <p className="text-2xl font-black text-sky-300 mt-1">{orders.length}</p>
        </div>
        <div className="rounded-2xl bg-royal-900 border border-gold-400/35 p-4">
          <p className="text-xs text-slate-400 flex items-center gap-1">
            <Crown className="w-3.5 h-3.5 text-gold-400" />
            VIP Subscription
          </p>
          <p className="text-base font-black text-gold-300 mt-1">
            {user.isVip ? `Active until ${new Date(user.vipUntil).toLocaleDateString()}` : "Inactive"}
          </p>
        </div>
      </div>

      {/* Subscriptions */}
      {subDocs.length > 0 && (
        <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-2">
          <h2 className="text-base font-black text-white">Subscription History</h2>
          {subDocs.map((s) => (
            <div
              key={String(s._id)}
              className="rounded-2xl bg-royal-800/70 border border-white/10 p-3 flex items-center justify-between text-xs"
            >
              <div>
                <p className="font-bold text-white">{s.planName}</p>
                <p className="text-slate-400 font-mono">Order: {s.orderId}</p>
              </div>
              <div className="text-right">
                <span className="uppercase font-black text-gold-300">{s.status}</span>
                <p className="text-slate-400">
                  Expires: {s.expiresAt ? new Date(s.expiresAt).toLocaleDateString() : "—"}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* UPI Orders Table */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3 shadow-royal">
        <h2 className="text-base font-black text-white">UPI Order & Refund History</h2>
        {orders.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">No UPI orders placed yet.</p>
        ) : (
          <div className="space-y-2.5">
            {orders.map((o) => (
              <div
                key={o.orderId}
                className="rounded-2xl bg-royal-800/70 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-white">
                    {o.productName}{" "}
                    <span className="font-mono text-gold-300">({o.orderId})</span>
                  </p>
                  <p className="text-slate-400">
                    Gateway: <span className="uppercase">{o.provider}</span> •{" "}
                    {o.utrNumber ? `UTR: ${o.utrNumber} • ` : ""}
                    {o.createdAt ? new Date(o.createdAt).toLocaleString() : ""}
                  </p>
                  {o.refundId && (
                    <p className="text-amber-300 font-semibold">
                      Refund Ref: {o.refundId} — {o.refundReason}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm font-black text-white">₹{o.amountInr}</p>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full uppercase text-[10px] font-black ${
                      o.status === "verified"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : o.status === "refunded"
                          ? "bg-amber-500/20 text-amber-300"
                          : o.status === "failed"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-slate-700 text-slate-200"
                    }`}
                  >
                    {o.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
