"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Crown, Lock, Sparkles } from "lucide-react";
import { claimSeasonRewardAction } from "@/actions/season-pass";
import { soundManager } from "@/lib/sound";
import { useLang } from "@/components/common/LanguageProvider";

export default function SeasonPassClient({ initialData }) {
  const router = useRouter();
  const { t: tr } = useLang();
  const [data, setData] = useState(initialData);
  const [busyKey, setBusyKey] = useState("");
  const [toast, setToast] = useState({ ok: true, text: "" });

  async function handleClaim(tier, track) {
    const key = `${tier}:${track}`;
    setBusyKey(key);
    setToast({ ok: true, text: "" });
    soundManager.play("click");
    const res = await claimSeasonRewardAction(tier, track);
    setBusyKey("");
    if (res.ok) {
      soundManager.play("win");
      setToast({ ok: true, text: res.message });
      setData((prev) => ({
        ...prev,
        tiers: prev.tiers.map((t) =>
          t.tier === tier
            ? { ...t, [track === "vip" ? "vipClaimed" : "freeClaimed"]: true }
            : t
        ),
      }));
      router.refresh();
    } else {
      setToast({ ok: false, text: res.error || "Could not claim reward." });
    }
  }

  const pct = Math.min(100, Math.round((data.currentTierXp / data.xpPerTier) * 100));

  return (
    <div className="space-y-5">
      {/* Season Hero Card */}
      <div className="rounded-3xl bg-gradient-to-br from-royal-800 via-royal-900 to-amber-950/60 border border-gold-400/40 p-5 shadow-royal space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-gold-500/20 text-gold-300">
              <Crown className="w-3.5 h-3.5" /> {data.season.title}
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">
              Tier {data.unlockedTier} <span className="text-gold-400">/ {data.season.maxTier}</span>
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">{data.season.subtitle}</p>
          </div>
          {data.isVip ? (
            <span className="px-3.5 py-2 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-black flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> VIP Pass Active
            </span>
          ) : (
            <Link
              href="/store"
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs shadow-gold active:scale-95 transition"
            >
              👑 Unlock VIP Track
            </Link>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-300">
            <span>Season XP: {data.seasonXp}</span>
            <span>
              {data.currentTierXp}/{data.xpPerTier} XP to Tier{" "}
              {Math.min(data.season.maxTier, data.unlockedTier + 1)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-royal-950 overflow-hidden border border-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-gold-400 to-amber-500 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {toast.text && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold border ${
            toast.ok
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
              : "bg-red-500/15 border-red-400/40 text-red-200"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* 15-Tier Free & VIP Reward Track */}
      <div className="space-y-2.5">
        {data.tiers.map((t) => (
          <div
            key={t.tier}
            className={`rounded-2xl p-3.5 border transition grid grid-cols-[54px_1fr_1fr] items-center gap-2.5 ${
              t.unlocked
                ? "bg-royal-900/90 border-gold-400/35"
                : "bg-royal-950/60 border-white/5 opacity-70"
            }`}
          >
            {/* Tier Badge */}
            <div
              className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center font-black border ${
                t.unlocked
                  ? "bg-gold-500/20 border-gold-400 text-gold-300"
                  : "bg-royal-900 border-white/10 text-slate-400"
              }`}
            >
              <span className="text-[9px] uppercase leading-none">Tier</span>
              <span className="text-base leading-tight">{t.tier}</span>
            </div>

            {/* Free Track */}
            <div className="rounded-xl bg-royal-950/80 border border-white/10 p-2.5 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-black text-sky-300">{tr("freePass")}</span>
                <p className="text-xs sm:text-sm font-extrabold text-white">🪙 {t.free.label}</p>
              </div>
              {t.freeClaimed ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {tr("claimed")}
                </span>
              ) : t.unlocked ? (
                <button
                  type="button"
                  disabled={busyKey === `${t.tier}:free`}
                  onClick={() => handleClaim(t.tier, "free")}
                  className="py-1.5 px-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-royal-950 font-black text-[11px] active:scale-95 transition"
                >
                  {busyKey === `${t.tier}:free` ? "..." : tr("claim")}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-bold">
                  <Lock className="w-3 h-3" /> {tr("locked")}
                </span>
              )}
            </div>

            {/* VIP Track */}
            <div className="rounded-xl bg-amber-950/35 border border-gold-400/35 p-2.5 flex flex-col justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase font-black text-gold-300">👑 VIP Pass</span>
                <p className="text-xs sm:text-sm font-extrabold text-gold-200">🪙 {t.vip.label}</p>
              </div>
              {t.vipClaimed ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                </span>
              ) : t.unlocked && data.isVip ? (
                <button
                  type="button"
                  disabled={busyKey === `${t.tier}:vip`}
                  onClick={() => handleClaim(t.tier, "vip")}
                  className="py-1.5 px-2.5 rounded-lg bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-[11px] active:scale-95 transition"
                >
                  {busyKey === `${t.tier}:vip` ? "..." : "Claim VIP"}
                </button>
              ) : !data.isVip ? (
                <Link
                  href="/store"
                  className="inline-flex items-center gap-1 text-[11px] text-gold-400 font-bold underline"
                >
                  <Lock className="w-3 h-3" /> Need VIP
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-bold">
                  <Lock className="w-3 h-3" /> Locked
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
