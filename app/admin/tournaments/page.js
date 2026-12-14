import { redirect } from "next/navigation";
import { Trophy } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { listTournaments } from "@/lib/tournament-service";
import { adminCancelTournamentAction, adminCreateTournamentAction } from "@/actions/features";
import { deleteTournamentAdminAction } from "@/actions/delete-actions";
import ConfirmDeleteButton from "@/components/common/ConfirmDeleteButton";

export const dynamic = "force-dynamic";

export default async function AdminTournamentsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "matches:moderate")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
        <p className="text-xs text-slate-400 mt-1">
          Role {admin.roleKey} cannot manage tournaments.
        </p>
      </div>
    );
  }
  const tournaments = await listTournaments();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Trophy className="w-6 h-6 text-gold-400" />
          Knockout Tournaments Management
        </h1>
        <p className="text-xs text-slate-400">
          Create & manage Free Demo Coin knockout brackets (4P / 8P, Classic or Rush)
        </p>
      </div>

      {/* Create New Tournament Form */}
      <form
        action={adminCreateTournamentAction}
        className="rounded-3xl bg-royal-900 border border-gold-400/30 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div className="lg:col-span-2 space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">Cup Title</label>
          <input
            name="title"
            required
            maxLength={60}
            placeholder="Weekend Royal Cup"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">Bracket Size</label>
          <select
            name="maxPlayers"
            defaultValue="4"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          >
            <option value="4">4 Players</option>
            <option value="8">8 Players</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">Variant</label>
          <select
            name="variant"
            defaultValue="rush"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          >
            <option value="rush">Rush (2 Tokens)</option>
            <option value="classic">Classic Ludo</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-slate-300 block">Entry / Prize (Demo)</label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              name="entryCoins"
              type="number"
              min="0"
              max="5000"
              defaultValue="0"
              placeholder="Entry"
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-2.5 py-2 text-xs text-white"
            />
            <input
              name="prizeCoins"
              type="number"
              min="100"
              max="50000"
              defaultValue="1000"
              placeholder="Prize"
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-2.5 py-2 text-xs text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          className="py-2.5 px-4 rounded-xl bg-gold-500 text-royal-950 font-black text-xs"
        >
          + Launch Cup
        </button>
      </form>

      {/* Active & Past Tournaments */}
      <div className="space-y-3">
        {tournaments.map((t) => (
          <div
            key={t.tournamentId}
            className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-black text-white">
                {t.title}{" "}
                <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-royal-800 text-gold-300 ml-1">
                  {t.status}
                </span>
              </p>
              <p className="text-xs text-slate-400">
                {t.tournamentId} • {t.participants.length}/{t.maxPlayers} Players •{" "}
                {t.variant.toUpperCase()} • Entry: {t.entryCoins} • Prize: {t.prizeCoins} Demo Coins
                {t.champion ? ` • Champion: ${t.champion.username}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {t.status === "open" || t.status === "active" ? (
                <form
                  action={async () => {
                    "use server";
                    await adminCancelTournamentAction(t.tournamentId);
                  }}
                >
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold"
                  >
                    Cancel Cup
                  </button>
                </form>
              ) : null}
              <ConfirmDeleteButton
                action={deleteTournamentAdminAction.bind(null, t.tournamentId)}
                confirmMessage={`Permanently delete tournament "${t.title}"?`}
                label="Delete"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
