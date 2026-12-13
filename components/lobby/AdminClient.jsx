"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Shield, StopCircle, Users } from "lucide-react";
import {
  resolveReportAction,
  terminateMatchAction,
  toggleUserBanAction,
  updateUserRoleAction,
} from "@/actions/admin";

export default function AdminClient({ users, matches, reports }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState("");

  async function runAction(id, fn) {
    setBusyId(id);
    setFeedback("");
    const res = await fn();
    setBusyId(null);
    if (!res?.ok && res?.error) {
      setFeedback(res.error);
    } else {
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-4 py-2.5 text-xs text-red-200 font-semibold">
          {feedback}
        </div>
      )}

      {/* User Management */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4">
        <h2 className="text-base font-black text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-blue-400" />
          User Management ({users.length} recent)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400 uppercase">
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Stats</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-bold text-white">{u.username}</p>
                    <p className="text-[11px] text-slate-400 font-mono">{u.playerId}</p>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        u.role === "admin"
                          ? "bg-gold-500/20 text-gold-300"
                          : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    {u.isBanned ? (
                      <span className="text-red-400 font-bold">Banned</span>
                    ) : u.isOnline ? (
                      <span className="text-emerald-400 font-bold">Online</span>
                    ) : (
                      <span className="text-slate-400">Offline</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {u.stats.wins}W / {u.stats.matches}M
                  </td>
                  <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() =>
                        runAction(u.id, () =>
                          updateUserRoleAction(u.id, u.role === "admin" ? "player" : "admin")
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-royal-800 hover:bg-royal-700 border border-white/10 text-[11px] font-bold text-gold-300 inline-flex items-center gap-1"
                    >
                      <Shield className="w-3 h-3" />
                      {u.role === "admin" ? "Demote" : "Make Admin"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => runAction(u.id, () => toggleUserBanAction(u.id))}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                        u.isBanned
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      <Ban className="w-3 h-3" />
                      {u.isBanned ? "Unban" : "Ban"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Match Monitoring */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4">
        <h2 className="text-base font-black text-white">Match Monitoring ({matches.length} recent)</h2>
        <div className="space-y-2">
          {matches.map((m) => (
            <div
              key={m.matchId}
              className="rounded-2xl bg-royal-800/70 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-xs font-bold text-white">
                  <span className="font-mono text-gold-300">{m.matchId}</span> •{" "}
                  <span className="uppercase">{m.mode}</span> •{" "}
                  <span
                    className={
                      m.status === "active"
                        ? "text-emerald-400"
                        : m.status === "finished"
                          ? "text-blue-300"
                          : "text-red-400"
                    }
                  >
                    {m.status}
                  </span>
                </p>
                <p className="text-[11px] text-slate-400">
                  Players: {(m.players || []).map((p) => p.username).join(", ")} • Turns: {m.turnCount}
                </p>
              </div>
              {m.status === "active" && (
                <button
                  type="button"
                  disabled={busyId === m.matchId}
                  onClick={() => runAction(m.matchId, () => terminateMatchAction(m.matchId))}
                  className="px-3 py-1.5 rounded-xl bg-red-500/20 text-red-300 text-xs font-bold inline-flex items-center gap-1"
                >
                  <StopCircle className="w-3.5 h-3.5" />
                  Stop Match
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Moderation Reports */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4">
        <h2 className="text-base font-black text-white">Player Reports ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="text-xs text-slate-400">No reports submitted.</p>
        ) : (
          <div className="space-y-2">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-2xl bg-royal-800/70 border border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white">
                    By {r.reporterUsername}{" "}
                    {r.reportedUsername ? `against ${r.reportedUsername}` : ""}{" "}
                    <span className="uppercase text-[10px] px-2 py-0.5 rounded-full bg-royal-950 text-gold-300">
                      {r.status}
                    </span>
                  </p>
                  <p className="text-xs text-slate-300">{r.reason}</p>
                </div>
                {r.status === "open" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        runAction(r.id, () => resolveReportAction(r.id, "resolved", "Reviewed by Admin"))
                      }
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() =>
                        runAction(r.id, () => resolveReportAction(r.id, "dismissed", "Dismissed"))
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-700 text-slate-200 text-xs font-bold"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
