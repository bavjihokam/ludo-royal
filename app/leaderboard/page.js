import Link from "next/link";
import { Crown, Medal, Trophy } from "lucide-react";
import { getDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getPeriodKeys } from "@/lib/leaderboard-service";
import AvatarBadge from "@/components/common/AvatarBadge";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage({ searchParams }) {
  const sp = await searchParams;
  const period = ["global", "weekly", "monthly"].includes(sp?.period) ? sp.period : "global";
  const periodKeys = getPeriodKeys();
  const periodKey = periodKeys[period];

  const user = await getCurrentUser();
  let entries = [];
  let dbError = "";

  try {
    const db = await getDb();
    const docs = await db
      .collection("leaderboard")
      .find({ period, periodKey })
      .sort({ points: -1, wins: -1, winRate: -1 })
      .limit(50)
      .toArray();

    entries = docs.map((d, idx) => ({
      rank: idx + 1,
      userId: d.userId,
      playerId: d.playerId,
      username: d.username,
      avatar: d.avatar || "crown",
      wins: d.wins || 0,
      matches: d.matches || 0,
      winRate: d.winRate || 0,
      points: d.points || 0,
      captures: d.captures || 0,
    }));
  } catch (err) {
    dbError = err.message;
  }

  const tabs = [
    { id: "global", label: "Global All-Time" },
    { id: "weekly", label: `Weekly (${periodKeys.weekly})` },
    { id: "monthly", label: `Monthly (${periodKeys.monthly})` },
  ];

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Trophy className="w-6 h-6 text-gold-400" />
            Royal Leaderboard
          </h1>
          <p className="text-xs text-slate-400">
            Live rankings updated automatically after every completed match
          </p>
        </div>
      </div>

      {/* Period Filter Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-royal-900 border border-white/10">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={`/leaderboard?period=${t.id}`}
            className={`py-2.5 px-2 rounded-xl text-center text-xs sm:text-sm font-extrabold transition ${
              period === t.id
                ? "bg-gradient-to-r from-gold-400 to-gold-500 text-royal-950 shadow"
                : "text-slate-300 hover:text-white"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {dbError && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 p-4 text-xs text-amber-200">
          Database unavailable: {dbError}
        </div>
      )}

      {/* Top 3 Podium */}
      {entries.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {entries.slice(0, 3).map((e) => (
            <div
              key={e.userId}
              className={`rounded-3xl p-5 border text-center space-y-2 shadow-royal ${
                e.rank === 1
                  ? "bg-gradient-to-b from-amber-500/25 to-royal-900 border-gold-400/60"
                  : e.rank === 2
                    ? "bg-gradient-to-b from-slate-400/20 to-royal-900 border-slate-300/40"
                    : "bg-gradient-to-b from-orange-700/25 to-royal-900 border-orange-400/40"
              }`}
            >
              <div className="flex justify-center">
                {e.rank === 1 ? (
                  <Crown className="w-6 h-6 text-gold-400" />
                ) : (
                  <Medal className="w-6 h-6 text-slate-300" />
                )}
              </div>
              <AvatarBadge avatar={e.avatar} size="md" />
              <div>
                <p className="font-black text-white truncate">{e.username}</p>
                <p className="text-[11px] font-mono text-slate-400">{e.playerId}</p>
              </div>
              <div className="flex items-center justify-center gap-3 text-xs pt-1">
                <span className="font-black text-gold-300">{e.points} pts</span>
                <span className="text-emerald-300 font-bold">{e.wins}W</span>
                <span className="text-slate-300">{e.winRate}%</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Ranked Table */}
      <div className="rounded-3xl bg-royal-900 border border-white/10 overflow-hidden shadow-royal">
        {entries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Trophy className="w-10 h-10 text-slate-600 mx-auto" />
            <p className="text-sm font-bold text-white">No ranked matches in this period yet</p>
            <p className="text-xs text-slate-400">
              Complete an Online, Private, or Computer match to claim #1 on the leaderboard!
            </p>
            <Link
              href="/lobby"
              className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs"
            >
              Play a Match
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-royal-950/80 text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4 text-right">Wins</th>
                  <th className="py-3 px-4 text-right">Matches</th>
                  <th className="py-3 px-4 text-right">Win %</th>
                  <th className="py-3 px-4 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((e) => {
                  const isMe = user && String(user.id) === String(e.userId);
                  return (
                    <tr
                      key={e.userId}
                      className={isMe ? "bg-gold-500/10" : "hover:bg-white/[0.02]"}
                    >
                      <td className="py-3 px-4 font-black text-gold-300">#{e.rank}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <AvatarBadge avatar={e.avatar} size="xs" />
                          <div>
                            <p className="font-bold text-white">
                              {e.username} {isMe && <span className="text-gold-300 text-[10px]">(You)</span>}
                            </p>
                            <p className="text-[10px] font-mono text-slate-400">{e.playerId}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-300">{e.wins}</td>
                      <td className="py-3 px-4 text-right text-slate-300">{e.matches}</td>
                      <td className="py-3 px-4 text-right text-slate-300">{e.winRate}%</td>
                      <td className="py-3 px-4 text-right font-black text-gold-300">{e.points}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
