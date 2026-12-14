import { redirect } from "next/navigation";
import { Gift } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getRewardsStatusForUser } from "@/lib/rewards-service";
import { getSpinStatusForUser } from "@/lib/spin-service";
import { getDailyMissionsForUser } from "@/lib/missions-service";
import { getMysteryChestStatus } from "@/lib/chest-service";
import RewardsClient from "@/components/rewards/RewardsClient";
import RoyalSpinWheel from "@/components/rewards/RoyalSpinWheel";
import DailyMissionsPanel from "@/components/rewards/DailyMissionsPanel";
import MysteryChestsPanel from "@/components/rewards/MysteryChestsPanel";
import PromoRedeemBox from "@/components/rewards/PromoRedeemBox";
import ReferralInviteCard from "@/components/rewards/ReferralInviteCard";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function RewardsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [data, spinStatus, missionStatus, chestStatus] = await Promise.all([
    getRewardsStatusForUser(user.id),
    getSpinStatusForUser(user.id),
    getDailyMissionsForUser(user.id),
    getMysteryChestStatus(user.id),
  ]);

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Gift className="w-6 h-6 text-gold-400" />
          <LocalizedText k="rewardsPageTitle" />
        </h1>
        <p className="text-xs text-slate-400">
          <LocalizedText k="rewardsPageSub" />
        </p>
      </div>
      <RoyalSpinWheel initialStatus={spinStatus} />
      <MysteryChestsPanel initialStatus={chestStatus} />
      <div className="grid md:grid-cols-2 gap-4">
        <PromoRedeemBox />
        <ReferralInviteCard referralCode={user.playerId} />
      </div>
      <DailyMissionsPanel initialMissions={missionStatus} />
      <RewardsClient data={data} />
    </main>
  );
}
