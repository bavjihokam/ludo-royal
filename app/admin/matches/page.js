import Link from "next/link";
import { redirect } from "next/navigation";
import { Eye, Film, Gamepad2, Search } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import ConfirmDeleteButton from "@/components/common/ConfirmDeleteButton";
import { deleteMatchAdminAction } from "@/actions/delete-actions";

export const dynamic = "force-dynamic";

export default async function AdminAllMatchesPage({ searchParams }) {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "matches:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
        <p className="text-xs text-slate-400 mt-1">
          Role {admin.roleKey} cannot access public matches archive.
        </p>
      </div>
    );
  }

  const sp = await searchParams;
  const q = String(sp?.q || "").trim();
  const status = String(sp?.status || "all");
  const sort = String(sp?.sort || "recent");

  const filter = {};
  if (status !== "all") filter.status = status;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ matchId: rx }, { roomCode: rx }, { "players.username": rx }];
  }

  const sortSpec =
    sort === "duration" ? { durationSec: -1, updatedAt: -1 } : { updatedAt: -1 };

  const db = await getDb();
  const docs = await db.collection("matches").find(filter).sort(sortSpec).limit(60).toArray();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Gamepad2 className="w-6 h-6 text-indigo-400" />
            All Matches Archive & Monitor
          </h1>
          <p className="text-xs text-slate-400">
            Search by Match ID, Room Code, or Player • Filter by status • Sort by duration
          </p>
        </div>
        <Link
          href="/admin/matches/live"
          className="px-4 py-2 rounded-xl bg-cyan-500 text-royal-950 font-black text-xs flex items-center gap-1.5"
        >
          <Eye className="w-4 h-4" />
          Live Matches Only
        </Link>
      </div>

      {/* Search / Filter / Sort Bar */}
      <form
        method="GET"
        className="rounded-2xl bg-royal-900 border border-white/10 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
      >
        <input
          name="q"
          defaultValue={q}
          placeholder="Match ID, Room Code, or Player..."
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        />
        <select
          name="status"
          defaultValue={status}
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="finished">Finished</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select
          name="sort"
          defaultValue={sort}
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        >
          <option value="recent">Sort: Most Recent</option>
          <option value="duration">Sort: Longest Duration</option>
        </select>
        <button
          type="submit"
          className="py-2 px-4 rounded-xl bg-gold-400 text-royal-950 font-black text-xs flex items-center justify-center gap-1"
        >
          <Search className="w-3.5 h-3.5" />
          Apply Filters
        </button>
      </form>

      <div className="space-y-3">
        {docs.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">No matches matched your filter.</p>
        ) : (
          docs.map((m) => (
            <div
              key={m.matchId}
              className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-black text-gold-300">{m.matchId}</span>
                  {m.roomCode && (
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-royal-950 text-slate-300">
                      Room {m.roomCode}
                    </span>
                  )}
                  <span className="uppercase text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                    {m.mode}
                  </span>
                  <span
                    className={`uppercase text-[10px] font-black px-2 py-0.5 rounded-full ${
                      m.status === "active"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : m.status === "paused"
                          ? "bg-amber-500/20 text-amber-300"
                          : m.status === "cancelled"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-slate-700 text-slate-200"
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Players: {(m.players || []).map((p) => `${p.username} (${p.playerId})`).join(" • ")}
                </p>
                <p className="text-[11px] text-slate-400">
                  Started: {m.startedAt ? new Date(m.startedAt).toLocaleString() : "—"} • Turns:{" "}
                  {m.turnCount || 0} {m.durationSec ? `• ${m.durationSec}s` : ""}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/admin/matches/${m.matchId}`}
                  className="px-3.5 py-2 rounded-xl bg-cyan-500 text-royal-950 font-black text-xs flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Watch Live
                </Link>
                <Link
                  href={`/admin/matches/${m.matchId}/replay`}
                  className="px-3.5 py-2 rounded-xl bg-purple-500/20 border border-purple-400/40 text-purple-200 font-bold text-xs flex items-center gap-1"
                >
                  <Film className="w-3.5 h-3.5" />
                  Replay
                </Link>
                {hasPermission(admin, "matches:moderate") && (
                  <ConfirmDeleteButton
                    action={deleteMatchAdminAction.bind(null, m.matchId)}
                    confirmMessage={`Permanently delete match ${m.matchId} and its replay logs?`}
                    iconOnly={true}
                    label="Delete Match"
                  />
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
