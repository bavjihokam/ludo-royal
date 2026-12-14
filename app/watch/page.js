import Link from "next/link";
import { Eye, Radio, Trophy } from "lucide-react";
import { listPublicLiveMatchesAction } from "@/actions/spectate";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function WatchLivePage() {
  const matches = await listPublicLiveMatchesAction();

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 pb-24 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-red-600/20 text-red-300 border border-red-400/35">
            <Radio className="w-3.5 h-3.5 animate-pulse" /> Royal TV • Public Live Arena
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">
            <LocalizedText k="watchPageTitle" />
          </h1>
          <p className="text-xs text-slate-300">
            <LocalizedText k="watchPageSub" />
          </p>
        </div>
        <Link href="/lobby" className="px-4 py-2 rounded-xl bg-gold-500 text-royal-950 font-black text-xs">
          Play a Match →
        </Link>
      </div>

      {matches.length === 0 ? (
        <div className="rounded-3xl bg-royal-900/80 border border-white/10 p-10 text-center space-y-3">
          <Eye className="w-10 h-10 text-slate-500 mx-auto" />
          <p className="text-base font-black text-white">No public online matches live right now</p>
          <p className="text-xs text-slate-400">
            Start an Online match or Tournament from the Lobby and it will appear live here!
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {matches.map((m) => (
            <div
              key={m.matchId}
              className="rounded-3xl bg-royal-900/95 border border-white/10 p-4 space-y-3 shadow-royal"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-gold-300 uppercase flex items-center gap-1.5">
                  {m.isTournament && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
                  {m.variant} • Turn #{m.turnCount}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-600/25 text-red-200 font-black">
                  LIVE
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {m.players.map((p, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-xl bg-royal-950 border border-white/10 text-xs font-bold text-white"
                  >
                    {p.username}
                  </span>
                ))}
              </div>
              <Link
                href={`/watch/${m.matchId}`}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-red-500 to-rose-600 text-white font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
              >
                <Eye className="w-4 h-4" /> Watch Live & Cheer
              </Link>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
