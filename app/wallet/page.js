import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowDownLeft, ArrowUpRight, Coins, Gift, ShieldAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getGameWalletHistory, getOrCreateGameWallet } from "@/lib/wallet-service";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function GameWalletPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [wallet, transactions] = await Promise.all([
    getOrCreateGameWallet(user.id),
    getGameWalletHistory(user.id, 50),
  ]);

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[10px] uppercase tracking-widest font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
            Virtual In-Game Coins • No Cash Withdrawal
          </span>
          <h1 className="text-2xl font-black text-white mt-1 flex items-center gap-2">
            <Coins className="w-6 h-6 text-gold-400" />
            <LocalizedText k="walletPageTitle" />
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/store?tab=coin_pack"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs flex items-center gap-1.5 shadow"
          >
            <Coins className="w-4 h-4" />
            Buy Coin Packs (UPI)
          </Link>
          <Link
            href="/rewards"
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs flex items-center gap-1.5 shadow-gold"
          >
            <Gift className="w-4 h-4" />
            Free Daily Coins
          </Link>
        </div>
      </div>

      {/* Balance Card */}
      <section className="rounded-3xl bg-gradient-to-br from-royal-800 via-royal-900 to-royal-950 border border-gold-400/40 p-6 shadow-royal grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400 font-bold">
            Available Free Demo Coins
          </p>
          <p className="text-4xl font-black text-gold-300 mt-1">
            {wallet.balance.toLocaleString()}
          </p>
          <p className="text-[11px] text-emerald-300 font-semibold mt-1">
            DEMO_COINS • Entertainment Only
          </p>
        </div>
        <div className="rounded-2xl bg-royal-950/70 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Total Earned</p>
          <p className="text-xl font-black text-emerald-300">
            +{wallet.totalEarned.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-royal-950/70 border border-white/10 p-4">
          <p className="text-xs text-slate-400">Total Used in Matches</p>
          <p className="text-xl font-black text-slate-200">
            {wallet.totalSpent.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Strict Wallet Isolation Notice */}
      <div className="rounded-2xl bg-blue-500/10 border border-blue-400/30 p-4 flex items-start gap-3 text-xs text-blue-100">
        <ShieldAlert className="w-5 h-5 text-blue-300 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-extrabold text-white">Virtual Royal Coins Policy (Entertainment Only)</p>
          <p>
            Earn free coins via Daily Login Rewards, Royal Spin Wheel, Achievements & Match Wins,
            or top up virtual <strong>Coin Packs via verified UPI</strong> in the{" "}
            <Link href="/store?tab=coin_pack" className="text-gold-300 font-bold underline">
              Royal Store
            </Link>
            . Coins can be spent on skins, dice, board themes, VIP Pass, and Knockout Tournaments —
            they are <strong>non-transferable</strong> and have <strong>no cash withdrawal</strong>.
            View UPI order receipts & refunds in{" "}
            <Link href="/payments" className="text-gold-300 font-bold underline">
              Payment Wallet
            </Link>
            .
          </p>
        </div>
      </div>

      {/* Transaction History */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3 shadow-royal">
        <h2 className="text-base font-black text-white">Demo Coin Ledger ({transactions.length})</h2>
        {transactions.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No transactions yet.</p>
        ) : (
          <div className="divide-y divide-white/5">
            {transactions.map((tx) => {
              const isCredit = tx.amount >= 0;
              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isCredit
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{tx.description}</p>
                      <p className="text-[11px] text-slate-400">
                        <span className="uppercase">{tx.type.replace("_", " ")}</span> •{" "}
                        {tx.createdAt ? new Date(tx.createdAt).toLocaleString() : ""}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-black ${
                        isCredit ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {isCredit ? `+${tx.amount}` : tx.amount}
                    </p>
                    <p className="text-[10px] text-slate-400">Bal: {tx.balanceAfter}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
