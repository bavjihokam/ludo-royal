import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/mongodb";
import MatchReplayClient from "@/components/admin/MatchReplayClient";

export const dynamic = "force-dynamic";

export default async function PublicMatchReplayPage({ params }) {
  const { matchId } = await params;
  const db = await getDb();
  const match = await db.collection("matches").findOne(
    { matchId },
    { projection: { matchId: 1, mode: 1, variant: 1, status: 1, players: 1, rankings: 1, gameState: 1 } }
  );
  if (!match) notFound();

  const eventsRaw = await db
    .collection("game_events")
    .find({ matchId, snapshot: { $ne: null } })
    .sort({ seq: 1 })
    .limit(400)
    .toArray();

  const events = eventsRaw.map((e) => ({
    seq: e.seq,
    type: e.type,
    actorName: e.actorName || "",
    color: e.color || "",
    payload: e.payload || {},
    snapshot: e.snapshot,
    createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : null,
  }));

  if (events.length === 0 && match.gameState) {
    events.push({
      seq: match.gameState.moveSeq || 1,
      type: "FINAL_STATE",
      actorName: "Match",
      color: "red",
      payload: { message: match.gameState.lastEvent?.message || "Final board state" },
      snapshot: match.gameState,
      createdAt: null,
    });
  }

  return (
    <main className="max-w-5xl mx-auto px-3.5 sm:px-4 py-5 pb-24 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-black uppercase text-gold-300">🎬 Official Match Replay</span>
          <h1 className="text-xl sm:text-2xl font-black text-white">
            Match <span className="font-mono text-gold-300">{matchId}</span>
          </h1>
        </div>
        <Link
          href="/history"
          className="px-3.5 py-2 rounded-xl bg-royal-800 border border-white/10 text-xs font-bold text-slate-200"
        >
          ← Back to History
        </Link>
      </div>
      <MatchReplayClient matchId={matchId} events={events} />
    </main>
  );
}
