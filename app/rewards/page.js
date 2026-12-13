import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getRewardsStatusForUser } from "@/lib/rewards-service";
import RewardsClient from "@/components/rewards/RewardsClient";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getRewardsStatusForUser(user.id);

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Gift className="w-6 h-6 text-gold-400" />
          Daily Rewards & Achievements
        </h1>
        <p className="text-xs text-slate-400">
          Server-validated daily streaks, achievements & referral bonuses (Free Demo Coins)
        </p>
      </div>
      <RewardsClient data={data} />
    </main>
  );
}
