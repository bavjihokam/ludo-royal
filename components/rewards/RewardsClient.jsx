"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Award, Check, Copy, Flame, Gift, Sparkles, Trophy } from "lucide-react";
import { claimAchievementAction, claimDailyRewardAction } from "@/actions/wallet";
import { soundManager } from "@/lib/sound";

export default function RewardsClient({ data }) {
  const router = useRouter();
  const [claiming, setClaiming] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function handleClaimDaily() {
    soundManager.play("click");
    setClaiming(true);
    setError("");
    const res = await claimDailyRewardAction();
    setClaiming(false);
    if (res.ok) {
      soundManager.play("win");
      setCelebration({
        title: `Day ${res.streakDay} Reward Claimed!`,
        coins: res.coins,
      });
      router.refresh();
    } else {
      setError(res.error || "Unable to claim daily reward.");
    }
  }

  async function handleClaimAchievement(rewardKey) {
    soundManager.play("click");
    setClaiming(true);
    setError("");
    const res = await claimAchievementAction(rewardKey);
    setClaiming(false);
    if (res.ok) {
      soundManager.play("safe");
      setCelebration({
        title: res.title || "Achievement Claimed!",
        coins: res.coins,
      });
      router.refresh();
    } else {
      setError(res.error || "Unable to claim achievement.");
    }
  }

  async function copyReferral() {
    try {
      await navigator.clipboard.writeText(data.referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-6">
      {/* Claim Celebration Banner */}
      {celebration && (
        <div className="rounded-3xl bg-gradient-to-r from-amber-500 via-gold-400 to-amber-500 text-royal-950 p-5 flex items-center justify-between gap-4 shadow-gold animate-bounce">
          <div className="flex items-center gap-3">
            <Sparkles className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-base font-black">{celebration.title}</p>
              <p className="text-xs font-extrabold">
                +{celebration.coins} Free Demo Coins credited to your Game Wallet!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCelebration(null)}
            className="px-3 py-1.5 rounded-xl bg-royal-950 text-gold-300 text-xs font-black"
          >
            Awesome!
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-4 py-3 text-xs text-red-200 font-semibold">
          {error}
        </div>
      )}

      {/* Streak & Balance Summary */}
      <section className="rounded-3xl bg-royal-900 border border-gold-400/35 p-5 flex flex-wrap items-center justify-between gap-4 shadow-royal">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center">
            <Flame className="w-6 h-6 text-orange-400" />
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold">
              Current Streak • {data.isVip ? "💎 VIP 2x Bonus Active" : "Standard"}
            </p>
            <p className="text-xl font-black text-white">
              {data.streak} Day{data.streak === 1 ? "" : "s"} • Wallet:{" "}
              <span className="text-gold-300">{data.wallet.balance.toLocaleString()} coins</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={claiming || data.claimedToday}
          onClick={handleClaimDaily}
          className={`px-5 py-3 rounded-2xl font-black text-sm flex items-center gap-2 transition ${
            data.claimedToday
              ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 cursor-default"
              : "bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 shadow-gold active:scale-95"
          }`}
        >
          <Gift className="w-4 h-4" />
          {data.claimedToday
            ? "Today's Reward Claimed ✓"
            : claiming
              ? "Claiming..."
              : `Claim Day ${data.nextDay} Reward`}
        </button>
      </section>

      {/* 7-Day Daily Reward Calendar */}
      <section className="space-y-3">
        <h2 className="text-xs uppercase tracking-widest font-extrabold text-gold-300">
          7-Day Royal Check-In Calendar
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {data.dailyCalendar.map((day) => (
            <div
              key={day.rewardKey}
              className={`rounded-2xl p-3.5 border text-center space-y-1.5 transition ${
                day.claimable
                  ? "bg-gradient-to-b from-amber-500/25 to-royal-900 border-gold-400 shadow-gold scale-[1.02]"
                  : day.claimed
                    ? "bg-emerald-500/10 border-emerald-400/35"
                    : "bg-royal-900 border-white/10"
              }`}
            >
              <p className="text-[11px] uppercase font-extrabold text-slate-300">Day {day.day}</p>
              <p className="text-2xl">{day.day === 7 ? "👑" : "🪙"}</p>
              <p className="text-base font-black text-gold-300">
                +{day.coins + day.vipBonusCoins}
              </p>
              <p className="text-[10px] text-slate-400 truncate">{day.title}</p>
              {day.claimed ? (
                <span className="inline-block text-[10px] font-bold text-emerald-300">Claimed ✓</span>
              ) : day.claimable ? (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={handleClaimDaily}
                  className="w-full py-1 rounded-lg bg-gold-400 text-royal-950 font-black text-[11px]"
                >
                  Claim
                </button>
              ) : (
                <span className="inline-block text-[10px] text-slate-500">Locked</span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Achievements */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3 shadow-royal">
        <h2 className="text-base font-black text-white flex items-center gap-2">
          <Award className="w-5 h-5 text-purple-400" />
          Achievement Rewards
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.achievements.map((ach) => (
            <div
              key={ach.rewardKey}
              className="rounded-2xl bg-royal-800/75 border border-white/10 p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1 flex-1">
                <p className="text-sm font-bold text-white">{ach.title}</p>
                <p className="text-xs text-slate-400">{ach.description}</p>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-gold-300 font-bold">+{ach.coins} Demo Coins</span>
                  <span className="text-slate-400">
                    ({ach.progress}/{ach.target})
                  </span>
                </div>
              </div>
              {ach.claimed ? (
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs font-bold shrink-0">
                  Claimed
                </span>
              ) : ach.claimable ? (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => handleClaimAchievement(ach.rewardKey)}
                  className="px-3.5 py-2 rounded-xl bg-gold-400 text-royal-950 font-black text-xs shrink-0"
                >
                  Claim
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-xl bg-royal-950 text-slate-500 text-xs font-bold shrink-0">
                  In Progress
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Referral Card */}
      <section className="rounded-3xl bg-gradient-to-r from-indigo-900/80 to-royal-900 border border-indigo-400/35 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-black text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-gold-400" />
            Invite Friends & Earn Free Referral Coins
          </h3>
          <p className="text-xs text-slate-300 mt-0.5">
            Share your Player / Referral Code when friends register on Ludo Royal!
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-4 py-2 rounded-xl bg-royal-950 border border-gold-400/40 font-mono text-sm font-black text-gold-300">
            {data.referralCode}
          </span>
          <button
            type="button"
            onClick={copyReferral}
            className="px-3.5 py-2 rounded-xl bg-gold-500 text-royal-950 font-extrabold text-xs flex items-center gap-1"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </section>

      {/* Reward Claim History */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
        <h2 className="text-base font-black text-white">Reward Claim History</h2>
        {data.history.length === 0 ? (
          <p className="text-xs text-slate-400">No rewards claimed yet.</p>
        ) : (
          <div className="divide-y divide-white/5">
            {data.history.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-white">{h.title}</p>
                  <p className="text-slate-400">
                    {h.claimedAt ? new Date(h.claimedAt).toLocaleString() : ""}
                  </p>
                </div>
                <span className="font-black text-emerald-300">+{h.coins} coins</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
