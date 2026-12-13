import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { canWatchMatch, hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import LiveSpectatorClient from "@/components/admin/LiveSpectatorClient";

export const dynamic = "force-dynamic";

export default async function AdminMatchSpectatorPage({ params }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const { matchId } = await params;
  const db = await getDb();
  const matchDoc = await db.collection("matches").findOne({ matchId });

  if (!matchDoc || !matchDoc.gameState) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-white/10 p-8 text-center space-y-3">
        <h1 className="text-lg font-black text-white">Match Not Found</h1>
        <Link href="/admin/matches/live" className="text-xs font-bold text-gold-300 underline">
          Back to Live Matches
        </Link>
      </div>
    );
  }

  if (!canWatchMatch(admin, matchDoc)) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center space-y-2">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
        <p className="text-xs text-slate-400">
          Role {admin.roleKey} is not permitted to spectate this match.
        </p>
      </div>
    );
  }

  const [eventDocs, diceDocs] = await Promise.all([
    db.collection("game_events").find({ matchId }).sort({ seq: 1 }).limit(80).toArray(),
    db.collection("dice_audit_logs").find({ matchId }).sort({ seq: 1 }).limit(80).toArray(),
  ]);

  const initialEvents = eventDocs.map((e) => ({
    seq: e.seq,
    type: e.type,
    actorName: e.actorName || "",
    color: e.color || null,
    payload: e.payload || {},
    createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : null,
  }));

  const initialDiceLogs = diceDocs.map((d) => ({
    seq: d.seq,
    username: d.username,
    playerId: d.playerId,
    color: d.color,
    diceValue: d.diceValue,
    rngSource: d.rngSource,
    isTestRoom: Boolean(d.isTestRoom),
    setByAdminUsername: d.setByAdminUsername || null,
    verificationHash: d.verificationHash,
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  }));

  return (
    <LiveSpectatorClient
      matchId={matchDoc.matchId}
      roomCode={matchDoc.roomCode || null}
      initialState={matchDoc.gameState}
      initialEvents={initialEvents}
      initialDiceLogs={initialDiceLogs}
      canModerate={hasPermission(admin, "matches:moderate")}
      canDiceControl={hasPermission(admin, "dice_testing:manage")}
      isSuperAdmin={admin.roleKey === "SUPER_ADMIN"}
    />
  );
}
