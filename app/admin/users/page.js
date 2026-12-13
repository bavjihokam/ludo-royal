import { redirect } from "next/navigation";
import { Search, Users } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { AdminUsersClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage({ searchParams }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "users:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
        <p className="text-xs text-slate-400 mt-1">
          Role {admin.roleKey} does not have permission to view users.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const q = String(sp?.q || "").trim();

  const db = await getDb();
  const filter = q
    ? {
        $or: [
          { username: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
          { playerId: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
          { email: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } },
        ],
      }
    : {};

  const docs = await db.collection("users").find(filter).sort({ createdAt: -1 }).limit(60).toArray();
  const uids = docs.map((d) => String(d._id));

  const [wallets, orderCounts, rewardCounts] = await Promise.all([
    db.collection("wallets").find({ userId: { $in: uids } }).toArray(),
    db
      .collection("payment_orders")
      .aggregate([{ $match: { userId: { $in: uids } } }, { $group: { _id: "$userId", c: { $sum: 1 } } }])
      .toArray(),
    db
      .collection("reward_claims")
      .aggregate([{ $match: { userId: { $in: uids } } }, { $group: { _id: "$userId", c: { $sum: 1 } } }])
      .toArray(),
  ]);

  const walletMap = new Map(wallets.map((w) => [w.userId, w.balance || 0]));
  const orderMap = new Map(orderCounts.map((o) => [o._id, o.c]));
  const rewardMap = new Map(rewardCounts.map((r) => [r._id, r.c]));

  const users = docs.map((d) => {
    const id = String(d._id);
    return {
      id,
      username: d.username,
      playerId: d.playerId,
      email: d.email || null,
      isOnline: Boolean(d.isOnline),
      isBanned: Boolean(d.isBanned),
      suspendedReason: d.suspendedReason || "",
      demoCoins: walletMap.get(id) ?? 0,
      upiOrdersCount: orderMap.get(id) ?? 0,
      rewardsClaimed: rewardMap.get(id) ?? 0,
      stats: { wins: d.stats?.wins || 0, matches: d.stats?.matches || 0 },
    };
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-blue-400" />
            User Management
          </h1>
          <p className="text-xs text-slate-400">
            Search players, inspect demo wallets, UPI order counts, rewards & suspend/restore accounts
          </p>
        </div>
        <form method="GET" className="flex gap-2">
          <input
            name="q"
            defaultValue={q}
            placeholder="Search username, email or LR-ID..."
            className="rounded-xl bg-royal-900 border border-white/15 px-3.5 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-gold-400 text-royal-950 font-black text-xs flex items-center gap-1"
          >
            <Search className="w-3.5 h-3.5" />
            Search
          </button>
        </form>
      </div>

      <AdminUsersClient users={users} canManage={hasPermission(admin, "users:manage")} />
    </div>
  );
}
