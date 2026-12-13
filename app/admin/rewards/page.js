import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";
import { AdminRewardsClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminRewardsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "rewards:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  await ensureDefaultPlatformData();
  const db = await getDb();
  const docs = await db.collection("rewards").find({}).sort({ type: 1, day: 1 }).toArray();
  const rewards = docs.map((r) => ({
    rewardKey: r.rewardKey,
    type: r.type,
    day: r.day || 0,
    title: r.title,
    coins: r.coins,
    active: r.active !== false,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Gift className="w-6 h-6 text-gold-400" />
          Daily Rewards & Schedule Configuration
        </h1>
        <p className="text-xs text-slate-400">
          Configure 7-day calendar amounts, welcome bonus, referral rewards, and achievements
        </p>
      </div>
      <AdminRewardsClient rewards={rewards} canManage={hasPermission(admin, "rewards:manage")} />
    </div>
  );
}
