import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, History, Swords, Trophy } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import ConfirmDeleteButton from "@/components/common/ConfirmDeleteButton";
import LocalizedText from "@/components/common/LocalizedText";
import {
  clearAllGameHistoryAction,
  deleteGameHistoryItemAction,
} from "@/actions/delete-actions";

export const dynamic = "force-dynamic";

function formatDuration(sec) {
  const s = Number(sec) || 0;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export default async function HistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = await getDb();
  const docs = await db
    .collection("game_history")
    .find({ userId: user.id })
    .sort({ completedAt: -1 })
    .limit(40)
    .toArray();

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <History className="w-6 h-6 text-emerald-400" />
            <LocalizedText k="historyPageTitle" />
          </h1>
          <p className="text-xs text-slate-400">
            <LocalizedText k="historyPageSub" />
          </p>
        </div>
        {docs.length > 0 && (
          <ConfirmDeleteButton
            action={clearAllGameHistoryAction}
            confirmMessage="Clear your entire game history list? (Your career stats and leaderboard points will remain.)"
            label="Clear All History"
          />
        )}
      </div>

      {docs.length === 0 ? (
        <div className="rounded-3xl bg-royal-900 border border-white/10 p-10 text-center space-y-3">
          <History className="w-10 h-10 text-slate-600 mx-auto" />
          <p className="text-sm font-bold text-white">No completed matches yet</p>
          <p className="text-xs text-slate-400">
            Finish a game against players or Computer AI and it will appear right here.
          </p>
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs"
          >
            Start Playing
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map((item) => (
            <div
              key={String(item._id)}
              className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                item.won
                  ? "bg-emerald-500/10 border-emerald-400/35"
                  : "bg-royal-900 border-white/10"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                      item.won
                        ? "bg-emerald-500 text-royal-950"
                        : "bg-royal-800 text-slate-300"
                    }`}
                  >
                    {item.won ? "Victory #1" : `Rank #${item.placement}`}
                  </span>
                  <span className="text-xs uppercase font-bold text-gold-300">{item.mode}</span>
                  <span className="text-xs text-slate-400">
                    {item.completedAt ? new Date(item.completedAt).toLocaleString() : ""}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Opponents:{" "}
                  {(item.opponents || []).map((o) => o.username).join(", ") || "—"}
                </p>
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-300">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-gold-400" />
                  +{item.pointsEarned || 0} pts
                </span>
                <span className="flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5 text-rose-400" />
                  {item.captures || 0}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-blue-400" />
                  {formatDuration(item.durationSec)}
                </span>
                {item.matchId && (
                  <Link
                    href={`/replay/${item.matchId}`}
                    className="px-2.5 py-1 rounded-lg bg-gold-500/20 border border-gold-400/35 text-gold-300 font-black text-[11px]"
                  >
                    🎬 Replay
                  </Link>
                )}
                <ConfirmDeleteButton
                  action={deleteGameHistoryItemAction.bind(null, String(item._id))}
                  confirmMessage="Delete this match from your history?"
                  iconOnly={true}
                  label="Delete History Entry"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
