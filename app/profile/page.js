import { redirect } from "next/navigation";
import { Award, Flame, Sparkles, Swords, Trophy } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { BADGE_CATALOG, computeUnlockedBadges, getLevelProgress } from "@/lib/progression";
import ProfileEditor from "@/components/profile/ProfileEditor";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const levelInfo = getLevelProgress(user.xp || 0);
  const unlockedSet = new Set(
    computeUnlockedBadges({ stats: user.stats, existingBadges: user.badges })
  );

  const statsCards = [
    { label: "Total Wins", value: user.stats.wins, icon: Trophy, color: "text-gold-400" },
    { label: "Matches Played", value: user.stats.matches, icon: Flame, color: "text-blue-400" },
    { label: "Win Rate", value: `${user.stats.winRate}%`, icon: Award, color: "text-emerald-400" },
    { label: "Captures", value: user.stats.captures, icon: Swords, color: "text-rose-400" },
  ];

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black text-white">
            <LocalizedText k="profilePageTitle" />
          </h1>
          <p className="text-xs text-slate-400">
            <LocalizedText k="profilePageSub" />
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-200 text-xs font-black">
            🔥 Streak: {user.winStreak || 0} (Best: {user.bestWinStreak || 0})
          </span>
        </div>
      </div>

      {/* XP & Royal Level Progress Card */}
      <section className="rounded-3xl bg-gradient-to-r from-royal-800 via-royal-900 to-royal-800 border border-gold-400/40 p-5 shadow-royal space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-gold-400 to-amber-600 text-royal-950 font-black text-lg flex items-center justify-center shadow-gold shrink-0">
              L{levelInfo.level}
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-widest font-black text-gold-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {levelInfo.rankTitle}
              </p>
              <p className="text-base font-black text-white">
                Level {levelInfo.level} • {levelInfo.totalXp.toLocaleString()} Total XP
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-gold-300 shrink-0">
            {levelInfo.progressPct}%
          </span>
        </div>

        <div className="h-3 rounded-full bg-royal-950 border border-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold-400 via-amber-400 to-emerald-400 transition-all"
            style={{ width: `${Math.max(4, levelInfo.progressPct)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400 font-semibold">
          <span>
            {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP to Level{" "}
            {Math.min(50, levelInfo.level + 1)}
          </span>
          <span>Win matches, capture tokens & spin wheel to earn XP!</span>
        </div>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statsCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="rounded-2xl bg-royal-900 border border-white/10 p-4 text-center space-y-1"
            >
              <Icon className={`w-5 h-5 mx-auto ${c.color}`} />
              <p className="text-xl font-black text-white">{c.value}</p>
              <p className="text-[11px] text-slate-400">{c.label}</p>
            </div>
          );
        })}
      </div>

      {/* Achievement Badges Showcase */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black uppercase tracking-wider text-gold-300">
            Royal Achievement Badges
          </h2>
          <span className="text-xs text-slate-400 font-bold">
            {unlockedSet.size}/{BADGE_CATALOG.length} Unlocked
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {BADGE_CATALOG.map((b) => {
            const unlocked = unlockedSet.has(b.key);
            return (
              <div
                key={b.key}
                className={`rounded-2xl p-3 border text-center space-y-1 transition ${
                  unlocked
                    ? "bg-gradient-to-b from-gold-500/20 to-royal-950 border-gold-400/50"
                    : "bg-royal-950/60 border-white/5 opacity-55"
                }`}
              >
                <div className="text-2xl">{b.icon}</div>
                <p className="text-xs font-extrabold text-white leading-tight">{b.name}</p>
                <p className="text-[10px] text-slate-400 leading-snug">{b.desc}</p>
                <span
                  className={`inline-block text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                    unlocked
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-white/5 text-slate-500"
                  }`}
                >
                  {unlocked ? "Unlocked" : "Locked"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <ProfileEditor user={user} />
    </main>
  );
}
