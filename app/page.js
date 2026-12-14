import Link from "next/link";
import { Crown, Flame, ShieldCheck, Trophy, Users } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import AvatarBadge from "@/components/common/AvatarBadge";
import LocalizedText from "@/components/common/LocalizedText";
import HomeActionGrid from "@/components/lobby/HomeActionGrid";

export const dynamic = "force-dynamic";

async function getLivePulse() {
  try {
    const db = await getDb();
    const [onlineCount, totalPlayers, completedMatches, settings] = await Promise.all([
      db.collection("users").countDocuments({ isOnline: true }),
      db.collection("users").countDocuments({}),
      db.collection("matches").countDocuments({ status: "finished" }),
      db.collection("platform_settings").findOne({ key: "global" }),
    ]);
    return {
      ok: true,
      onlineCount,
      totalPlayers,
      completedMatches,
      maintenanceMode: Boolean(settings?.maintenanceMode),
      maintenanceMessage: settings?.maintenanceMessage || "",
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message,
      onlineCount: 0,
      totalPlayers: 0,
      completedMatches: 0,
    };
  }
}

export default async function HomePage() {
  const [user, pulse] = await Promise.all([getCurrentUser(), getLivePulse()]);

  return (
    <main className="max-w-5xl mx-auto px-4 py-5 sm:py-8 space-y-6">
      {/* Database configuration notice if MONGODB_URI is not connected yet */}
      {!pulse.ok && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/50 p-4 text-xs text-amber-100 space-y-1">
          <p className="font-extrabold text-amber-300">MongoDB Connection Notice</p>
          <p>
            Unable to connect to MongoDB right now ({pulse.error}). Set your free MongoDB Atlas URI
            (or start local <code className="font-mono">mongod</code>) in{" "}
            <code className="font-mono">.env.local</code> and reload.
          </p>
        </div>
      )}

      {/* Maintenance Announcement Banner when enabled by Admin */}
      {pulse.ok && pulse.maintenanceMode && (
        <div className="rounded-2xl bg-amber-500/20 border border-amber-400/50 p-4 text-xs text-amber-100 font-bold">
          🛠️ Maintenance Notice: {pulse.maintenanceMessage || "Scheduled maintenance is in progress."}
        </div>
      )}

      {/* Royal Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-royal-800 via-royal-900 to-royal-950 border border-gold-400/35 p-5 sm:p-7 shadow-royal">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-gold-500/10 blur-2xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-5 relative z-10">
          <div className="flex items-center gap-4 w-full sm:w-auto">
            <img
              src="/icons/crown.svg"
              alt="Ludo Royal Crest"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl shadow-gold animate-float-slow shrink-0"
            />
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider font-extrabold px-3 py-1 rounded-full bg-gold-500/20 text-gold-300 border border-gold-400/30">
                <Crown className="w-3.5 h-3.5" />
                <LocalizedText k="heroBadge" />
              </span>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white mt-1.5">
                LUDO{" "}
                <span className="bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent">
                  ROYAL
                </span>
              </h1>
              <p className="text-sm text-slate-200 mt-1">
                <LocalizedText k="heroSub" />
              </p>
            </div>
          </div>

          {/* Live Arena Stats Strip */}
          <div className="grid grid-cols-3 gap-2.5 w-full sm:w-auto shrink-0">
            <div className="rounded-2xl bg-royal-950/75 border border-white/10 px-3 py-3 text-center">
              <Users className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
              <p className="text-lg font-black text-white">{pulse.onlineCount}</p>
              <p className="text-xs text-slate-300 font-semibold">Online</p>
            </div>
            <div className="rounded-2xl bg-royal-950/75 border border-white/10 px-3 py-3 text-center">
              <Flame className="w-5 h-5 text-orange-400 mx-auto mb-1" />
              <p className="text-lg font-black text-white">{pulse.completedMatches}</p>
              <p className="text-xs text-slate-300 font-semibold">Matches</p>
            </div>
            <div className="rounded-2xl bg-royal-950/75 border border-white/10 px-3 py-3 text-center">
              <Trophy className="w-5 h-5 text-gold-400 mx-auto mb-1" />
              <p className="text-lg font-black text-white">{pulse.totalPlayers}</p>
              <p className="text-xs text-slate-300 font-semibold">Players</p>
            </div>
          </div>
        </div>

        {/* Logged-in Player Quick Stats Bar */}
        {user && (
          <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <AvatarBadge avatar={user.avatar} size="md" online={true} />
              <div>
                <p className="text-base font-black text-white flex items-center gap-2">
                  {user.username}
                  {user.role === "admin" && (
                    <Link
                      href="/admin/dashboard"
                      className="text-xs px-2.5 py-0.5 rounded-full bg-gold-500/20 text-gold-300 border border-gold-400/30 inline-flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Admin
                    </Link>
                  )}
                </p>
                <p className="text-xs text-slate-300 font-mono">{user.playerId}</p>
              </div>
            </div>

            <div className="flex items-center gap-5 text-sm">
              <div>
                <span className="text-xs text-slate-400 block">Wins</span>
                <span className="font-black text-emerald-300 text-base">{user.stats.wins}</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Win Rate</span>
                <span className="font-black text-gold-300 text-base">{user.stats.winRate}%</span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Points</span>
                <span className="font-black text-blue-300 text-base">{user.stats.points}</span>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Complete 10-Button Working Home Screen Grid */}
      <HomeActionGrid user={user} />
    </main>
  );
}
