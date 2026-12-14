import Link from "next/link";
import { redirect } from "next/navigation";
import { Eye, Radio } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import ConfirmDeleteButton from "@/components/common/ConfirmDeleteButton";
import { deleteMatchAdminAction } from "@/actions/delete-actions";

export const dynamic = "force-dynamic";

export default async function AdminLiveMatchesPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "matches:watch") && !hasPermission(admin, "matches:watch_test")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const filter = hasPermission(admin, "matches:watch")
    ? { status: { $in: ["active", "paused"] } }
    : { status: { $in: ["active", "paused"] }, isTestRoom: true };

  const liveDocs = await db
    .collection("matches")
    .find(filter)
    .sort({ updatedAt: -1 })
    .limit(50)
    .toArray();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-400/30">
            <Radio className="w-3 h-3 animate-pulse" />
            Live Monitoring Feed
          </span>
          <h1 className="text-2xl font-black text-white mt-1">
            Running Live Matches ({liveDocs.length})
          </h1>
          <p className="text-xs text-slate-400">
            Click WATCH LIVE on any running match to open the read-only real-time spectator board
          </p>
        </div>
      </div>

      {liveDocs.length === 0 ? (
        <div className="rounded-3xl bg-royal-900 border border-white/10 p-10 text-center space-y-2">
          <p className="text-sm font-bold text-white">No matches currently running</p>
          <p className="text-xs text-slate-400">
            Start a match in the Lobby or create a Test Room to watch live gameplay here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {liveDocs.map((m) => {
            const gs = m.gameState || {};
            const activePlayer = gs.players?.[gs.turnIndex];
            const connectedCount = (gs.players || []).filter((p) => p.isConnected !== false).length;

            return (
              <div
                key={m.matchId}
                className="rounded-3xl bg-royal-900 border border-cyan-400/30 p-5 space-y-3 shadow-royal"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-gold-300">
                        {m.matchId}
                      </span>
                      {m.roomCode && (
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-royal-950 text-slate-300">
                          Room {m.roomCode}
                        </span>
                      )}
                      {m.isTestRoom && (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-400 text-royal-950">
                          TEST MODE
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Mode: <strong className="uppercase text-white">{m.mode}</strong> • Status:{" "}
                      <strong className="uppercase text-emerald-300">{m.status}</strong> • Started:{" "}
                      {m.startedAt ? new Date(m.startedAt).toLocaleTimeString() : "—"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/admin/matches/${m.matchId}`}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 text-royal-950 font-black text-xs flex items-center gap-1.5 shrink-0 shadow"
                    >
                      <Eye className="w-4 h-4" />
                      WATCH LIVE
                    </Link>
                    {hasPermission(admin, "matches:moderate") && (
                      <ConfirmDeleteButton
                        action={deleteMatchAdminAction.bind(null, m.matchId)}
                        confirmMessage={`Delete live match ${m.matchId} permanently?`}
                        iconOnly={true}
                        label="Delete Match"
                      />
                    )}
                  </div>
                </div>

                {/* 4 Players Grid */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(gs.players || []).map((p) => (
                    <div
                      key={p.userId}
                      className="rounded-xl bg-royal-950/75 border border-white/10 px-3 py-2 flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{p.username}</p>
                        <p className="text-[10px] font-mono text-slate-400">{p.playerId}</p>
                      </div>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          p.isConnected !== false ? "bg-emerald-400" : "bg-red-500"
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 pt-2 border-t border-white/10">
                  <span>
                    Turn: <strong className="text-gold-300">{activePlayer?.username || "—"}</strong>
                  </span>
                  <span>
                    Dice: <strong className="text-white">{gs.diceValue ?? "—"}</strong>
                  </span>
                  <span>
                    Connected: <strong className="text-emerald-300">{connectedCount}/{gs.players?.length || 0}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
