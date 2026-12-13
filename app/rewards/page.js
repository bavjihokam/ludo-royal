import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getRewardsStatusForUser } from "@/lib/rewards-service";
import { getSpinStatusForUser } from "@/lib/spin-service";
import RewardsClient from "@/components/rewards/RewardsClient";
import RoyalSpinWheel from "@/components/rewards/RoyalSpinWheel";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [data, spinStatus] = await Promise.all([
    getRewardsStatusForUser(user.id),
    getSpinStatusForUser(user.id),
  ]);

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Gift className="w-6 h-6 text-gold-400" />
          Daily Rewards, Spin Wheel & Achievements
        </h1>
        <p className="text-xs text-slate-400">
          Server-validated daily spin wheel, streaks, achievements & referral bonuses (Free Demo Coins)
        </p>
      </div>
      <RoyalSpinWheel initialStatus={spinStatus} />
      <RewardsClient data={data} />
    </main>
  );
}
