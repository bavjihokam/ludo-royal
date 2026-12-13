import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  Ban,
  Coins,
  DoorOpen,
  Eye,
  Flag,
  FlaskConical,
  Gamepad2,
  Gift,
  Receipt,
  Trophy,
  Users,
} from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { getDb } from "@/lib/mongodb";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  await ensureDefaultPlatformData();
  const db = await getDb();

  const [
    totalUsers,
    activeUsers,
    onlinePlayers,
    totalMatches,
    liveMatches,
    completedMatches,
    cancelledMatches,
    totalWalletTx,
    totalPaymentOrders,
    totalRewardsIssued,
    activeRooms,
    openReports,
  ] = await Promise.all([
    db.collection("users").countDocuments({}),
    db.collection("users").countDocuments({ isBanned: { $ne: true } }),
    db.collection("users").countDocuments({ isOnline: true }),
    db.collection("matches").countDocuments({}),
    db.collection("matches").countDocuments({ status: { $in: ["active", "paused"] } }),
    db.collection("matches").countDocuments({ status: "finished" }),
    db.collection("matches").countDocuments({ status: { $in: ["cancelled", "abandoned"] } }),
    db.collection("wallet_transactions").countDocuments({}),
    db.collection("payment_orders").countDocuments({}),
    db.collection("reward_claims").countDocuments({}),
    db.collection("rooms").countDocuments({ status: { $in: ["waiting", "playing"] } }),
    db.collection("reported_players").countDocuments({ status: "open" }),
  ]);

  const revenueAgg = await db
    .collection("payment_orders")
    .aggregate([
      { $match: { status: "verified" } },
      { $group: { _id: null, totalInr: { $sum: "$amountInr" } } },
    ])
    .toArray();
  const verifiedRevenueInr = revenueAgg[0]?.totalInr || 0;

  const stats = [
    { label: "Total Registered Users", value: totalUsers, icon: Users, color: "text-blue-400" },
    { label: "Active Users", value: activeUsers, icon: Activity, color: "text-emerald-400" },
    { label: "Online Players", value: onlinePlayers, icon: Activity, color: "text-green-400" },
    { label: "Total Matches", value: totalMatches, icon: Gamepad2, color: "text-indigo-400" },
    { label: "Live Matches", value: liveMatches, icon: Eye, color: "text-cyan-400" },
    { label: "Completed Matches", value: completedMatches, icon: Trophy, color: "text-gold-400" },
    { label: "Cancelled Matches", value: cancelledMatches, icon: Ban, color: "text-red-400" },
    { label: "Total Transactions", value: totalWalletTx + totalPaymentOrders, icon: Coins, color: "text-amber-400" },
    { label: "Total Rewards Issued", value: totalRewardsIssued, icon: Gift, color: "text-pink-400" },
    { label: "Verified UPI Revenue", value: `₹${verifiedRevenueInr}`, icon: Receipt, color: "text-sky-400" },
    { label: "Active Rooms", value: activeRooms, icon: DoorOpen, color: "text-purple-400" },
    { label: "Open Reports", value: openReports, icon: Flag, color: "text-rose-400" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white">Super Admin Dashboard</h1>
          <p className="text-xs text-slate-400">
            Signed in as <strong>{admin.username}</strong> • Role:{" "}
            <strong className="text-gold-300">{admin.roleKey}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/matches/live"
            className="px-4 py-2 rounded-xl bg-cyan-500 text-royal-950 font-black text-xs flex items-center gap-1.5"
          >
            <Eye className="w-4 h-4" />
            Live Matches ({liveMatches})
          </Link>
          <Link
            href="/admin/test-rooms"
            className="px-4 py-2 rounded-xl bg-amber-400 text-royal-950 font-black text-xs flex items-center gap-1.5"
          >
            <FlaskConical className="w-4 h-4" />
            Test Rooms
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="rounded-2xl bg-royal-900 border border-white/10 p-4 space-y-1.5"
            >
              <Icon className={`w-5 h-5 ${s.color}`} />
              <p className="text-2xl font-black text-white">{s.value}</p>
              <p className="text-[11px] text-slate-400">{s.label}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
