"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Flame, Target } from "lucide-react";
import { claimDailyMissionAction } from "@/actions/notifications";
import { soundManager } from "@/lib/sound";

export default function DailyMissionsPanel({ initialMissions }) {
  const router = useRouter();
  const [missions, setMissions] = useState(initialMissions?.missions || []);
  const [busyKey, setBusyKey] = useState(null);
  const [msg, setMsg] = useState("");

  async function handleClaim(missionKey) {
    soundManager.play("click");
    setBusyKey(missionKey);
    setMsg("");
    const res = await claimDailyMissionAction(missionKey);
    setBusyKey(null);
    if (res?.ok) {
      soundManager.play("win");
      setMissions((prev) =>
        prev.map((m) => (m.key === missionKey ? { ...m, claimed: true } : m))
      );
      setMsg(`Claimed +${res.coins} Coins & +${res.xp} XP for "${res.title}"!`);
      router.refresh();
    } else {
      setMsg(res?.error || "Could not claim mission.");
    }
  }

  return (
    <section className="rounded-3xl bg-royal-900 border border-emerald-400/35 p-5 space-y-4 shadow-royal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Target className="w-5 h-5 text-emerald-400" />
            Today&apos;s Mini Missions
          </h2>
          <p className="text-xs text-slate-400">
            Complete quick daily quests to earn extra Free Coins & XP (Resets daily UTC)
          </p>
        </div>
        {(initialMissions?.winStreak || 0) > 0 && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/20 border border-orange-400/50 text-orange-200 text-xs font-black">
            <Flame className="w-4 h-4 text-orange-400" />
            {initialMissions.winStreak} Win Streak!
          </span>
        )}
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5 text-xs text-emerald-200 font-bold">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {missions.map((m) => {
          const pct = Math.min(100, Math.round((m.current / m.target) * 100));
          return (
            <div
              key={m.key}
              className={`rounded-2xl p-4 border space-y-3 ${
                m.claimed
                  ? "bg-emerald-500/10 border-emerald-400/35"
                  : m.completed
                    ? "bg-gold-500/15 border-gold-400/50"
                    : "bg-royal-950/70 border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{m.icon}</span>
                  <div>
                    <p className="text-xs font-black text-white">{m.title}</p>
                    <p className="text-[11px] text-slate-400">{m.desc}</p>
                  </div>
                </div>
                <span className="text-[11px] font-black text-gold-300 shrink-0">
                  +{m.coins}🪙
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-bold text-slate-300">
                  <span>Progress</span>
                  <span>
                    {m.current}/{m.target}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-royal-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-gold-400 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {m.claimed ? (
                <div className="py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-black flex items-center justify-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Claimed Today
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!m.completed || busyKey === m.key}
                  onClick={() => handleClaim(m.key)}
                  className={`w-full py-2 rounded-xl text-xs font-black transition ${
                    m.completed
                      ? "bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 shadow-gold active:scale-95"
                      : "bg-royal-800 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  {busyKey === m.key
                    ? "Claiming..."
                    : m.completed
                      ? `Claim +${m.coins} Coins & +${m.xp} XP`
                      : "In Progress"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
