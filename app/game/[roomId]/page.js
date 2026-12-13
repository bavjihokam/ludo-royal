import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import GameArena from "@/components/board/GameArena";

export const dynamic = "force-dynamic";

export default async function GameRoomPage({ params }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const resolvedParams = await params;
  const roomId = resolvedParams.roomId;

  const db = await getDb();
  let matchDoc = await db.collection("matches").findOne({ matchId: roomId });

  // Also allow visiting by 6-char roomCode if a room has already started
  if (!matchDoc && roomId && roomId.length === 6) {
    matchDoc = await db
      .collection("matches")
      .findOne({ roomCode: roomId.toUpperCase() }, { sort: { createdAt: -1 } });
  }

  if (!matchDoc || !matchDoc.gameState) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-royal-900 border border-white/15 p-7 text-center space-y-4">
          <h1 className="text-xl font-black text-white">Match Not Found</h1>
          <p className="text-xs text-slate-400">
            This game room does not exist or has expired.
          </p>
          <Link
            href="/lobby"
            className="inline-block px-5 py-3 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm"
          >
            Back to Lobby
          </Link>
        </div>
      </main>
    );
  }

  const isParticipant =
    matchDoc.players.some((p) => String(p.userId) === String(user.id)) ||
    matchDoc.ownerUserId === user.id ||
    user.role === "admin";

  if (!isParticipant) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-royal-900 border border-red-500/40 p-7 text-center space-y-4">
          <h1 className="text-xl font-black text-white">Access Denied</h1>
          <p className="text-xs text-slate-300">
            You are not a registered player in this match.
          </p>
          <Link
            href="/lobby"
            className="inline-block px-5 py-3 rounded-xl bg-gold-500 text-royal-950 font-black text-sm"
          >
            Return to Lobby
          </Link>
        </div>
      </main>
    );
  }

  const serializableMatch = {
    matchId: matchDoc.matchId,
    roomCode: matchDoc.roomCode || null,
    tournamentId: matchDoc.tournamentId || null,
    rematchMatchId: matchDoc.rematchMatchId || null,
    mode: matchDoc.mode,
    status: matchDoc.status,
    gameState: matchDoc.gameState,
  };

  return <GameArena initialMatch={serializableMatch} currentUser={user} />;
}
