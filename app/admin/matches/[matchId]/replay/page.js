import Link from "next/link";
import { redirect } from "next/navigation";
import { Film } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { canWatchMatch, hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import MatchReplayClient from "@/components/admin/MatchReplayClient";

export const dynamic = "force-dynamic";

export default async function AdminMatchReplayPage({ params }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const { matchId } = await params;
  const db = await getDb();
  const matchDoc = await db.collection("matches").findOne({ matchId });

  if (!matchDoc || !matchDoc.gameState) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-white/10 p-8 text-center">
        <h1 className="text-lg font-black text-white">Match Not Found</h1>
      </div>
    );
  }

  if (!hasPermission(admin, "matches:replay") && !canWatchMatch(admin, matchDoc)) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const events = await db
    .collection("game_events")
    .find({ matchId, snapshot: { $ne: null } })
    .sort({ seq: 1 })
    .limit(400)
    .toArray();

  const frames = events.map((e) => ({
    seq: e.seq,
    type: e.type,
    message: e.payload?.message || `${e.actorName || "System"}: ${e.type}`,
    snapshot: e.snapshot,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Film className="w-6 h-6 text-purple-400" />
            Match Replay Viewer
          </h1>
          <p className="text-xs text-slate-400">
            Turn-by-turn verifiable replay from immutable game_events snapshots
          </p>
        </div>
        <Link
          href={`/admin/matches/${matchId}`}
          className="px-4 py-2 rounded-xl bg-royal-800 border border-white/10 text-xs font-bold text-slate-200"
        >
          ← Back to Match Inspector
        </Link>
      </div>

      <MatchReplayClient
        matchId={matchDoc.matchId}
        frames={frames}
        fallbackState={matchDoc.gameState}
      />
    </div>
  );
}
