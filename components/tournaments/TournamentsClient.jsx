"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bot, Coins, Crown, Play, Trophy, Users, Zap } from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import {
  joinTournamentAction,
  leaveTournamentAction,
  startTournamentWithBotsAction,
} from "@/actions/features";
import { soundManager } from "@/lib/sound";

export default function TournamentsClient({ initialTournaments, currentUser, walletBalance }) {
  const router = useRouter();
  const [tournaments, setTournaments] = useState(initialTournaments || []);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  function updateOne(updated) {
    if (!updated) return;
    setTournaments((prev) =>
      prev.map((t) => (t.tournamentId === updated.tournamentId ? updated : t))
    );
  }

  async function handleJoin(tournamentId) {
    soundManager.play("click");
    setError("");
    setStatus("");
    setBusyId(tournamentId);
    const res = await joinTournamentAction(tournamentId);
    setBusyId(null);
    if (!res?.ok) {
      setError(res?.error || "Could not join tournament.");
      return;
    }
    updateOne(res.tournament);
    setStatus(res.started ? "Tournament bracket is full and LIVE!" : "Joined tournament!");
    router.refresh();
  }

  async function handleLeave(tournamentId) {
    soundManager.play("click");
    setError("");
    setStatus("");
    setBusyId(tournamentId);
    const res = await leaveTournamentAction(tournamentId);
    setBusyId(null);
    if (!res?.ok) {
      setError(res?.error || "Could not leave tournament.");
      return;
    }
    updateOne(res.tournament);
    setStatus("Left tournament. Demo entry coins refunded.");
    router.refresh();
  }

  async function handleStartWithBots(tournamentId) {
    soundManager.play("safe");
    setError("");
    setStatus("");
    setBusyId(tournamentId);
    const res = await startTournamentWithBotsAction(tournamentId);
    setBusyId(null);
    if (!res?.ok) {
      setError(res?.error || "Could not start tournament.");
      return;
    }
    updateOne(res.tournament);
    setStatus("Bracket started! Tap 'Play My Match' to enter your round.");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* Wallet Strip */}
      <div className="rounded-2xl bg-royal-900 border border-gold-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Coins className="w-5 h-5 text-gold-400" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-bold">
              Your Game Wallet (Free Demo Coins)
            </p>
            <p className="text-lg font-black text-gold-300">
              {Number(walletBalance || 0).toLocaleString()} Coins
            </p>
          </div>
        </div>
        <span className="text-[11px] px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-bold">
          Free Demo Coins Only • Zero Real-Money Wagering
        </span>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-xs text-red-200 font-semibold">
          {error}
        </div>
      )}
      {status && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 font-semibold">
          {status}
        </div>
      )}

      {/* Tournaments List */}
      <div className="space-y-5">
        {tournaments.map((t) => {
          const isJoined = (t.participants || []).some(
            (p) => String(p.userId) === String(currentUser.id)
          );
          const isBusy = busyId === t.tournamentId;

          // Find active match for currentUser in this bracket
          let myActiveMatchId = null;
          for (const r of t.rounds || []) {
            for (const m of r.matches || []) {
              if (
                m.status === "active" &&
                m.matchId &&
                (String(m.playerA?.userId) === String(currentUser.id) ||
                  String(m.playerB?.userId) === String(currentUser.id))
              ) {
                myActiveMatchId = m.matchId;
              }
            }
          }

          return (
            <article
              key={t.tournamentId}
              className="rounded-3xl bg-royal-900 border border-white/15 p-5 space-y-4 shadow-royal"
            >
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        t.status === "open"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : t.status === "active"
                            ? "bg-amber-500/20 text-amber-300"
                            : t.status === "completed"
                              ? "bg-purple-500/20 text-purple-200"
                              : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {t.status}
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-royal-800 text-gold-300 flex items-center gap-1">
                      <Zap className="w-3 h-3" />
                      {t.variant === "rush" ? "Rush (2 Tokens)" : "Classic Ludo"}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{t.tournamentId}</span>
                  </div>
                  <h2 className="text-lg font-black text-white mt-1 flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-gold-400 shrink-0" />
                    {t.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2 text-right">
                  <div className="px-3 py-1.5 rounded-xl bg-royal-950 border border-white/10">
                    <p className="text-[10px] uppercase text-slate-400 font-bold">Entry</p>
                    <p className="text-xs font-black text-white">
                      {t.entryCoins === 0 ? "FREE" : `${t.entryCoins} Coins`}
                    </p>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-gold-500/15 border border-gold-400/40">
                    <p className="text-[10px] uppercase text-gold-300 font-bold">Prize Pool</p>
                    <p className="text-xs font-black text-gold-300">
                      🏆 {t.prizeCoins.toLocaleString()} Coins
                    </p>
                  </div>
                </div>
              </div>

              {/* Open Registration Slots */}
              {t.status === "open" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-slate-300 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-gold-400" />
                      Registered Players ({t.participants.length}/{t.maxPlayers})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {Array.from({ length: t.maxPlayers }).map((_, idx) => {
                      const p = t.participants[idx];
                      return (
                        <div
                          key={idx}
                          className={`rounded-xl p-2.5 border flex items-center gap-2 ${
                            p
                              ? "bg-royal-800/80 border-gold-400/30"
                              : "bg-royal-950/60 border-dashed border-white/10"
                          }`}
                        >
                          {p ? (
                            <>
                              <AvatarBadge avatar={p.avatar} size="xs" online={true} />
                              <span className="text-xs font-bold text-white truncate">
                                {p.username}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-500 font-semibold">
                              Open Slot #{idx + 1}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!isJoined ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleJoin(t.tournamentId)}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs shadow-gold active:scale-95 transition"
                      >
                        {isBusy
                          ? "Joining..."
                          : t.entryCoins > 0
                            ? `Join Cup (${t.entryCoins} Demo Coins)`
                            : "Join Free Cup"}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStartWithBots(t.tournamentId)}
                          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs flex items-center gap-1.5 active:scale-95 transition"
                        >
                          <Bot className="w-4 h-4" />
                          {isBusy ? "Starting..." : "Fill Bots & Start Now"}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleLeave(t.tournamentId)}
                          className="px-4 py-2.5 rounded-xl bg-royal-800 border border-white/10 text-slate-300 font-bold text-xs"
                        >
                          Leave Cup
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Live / Completed Knockout Bracket Tree */}
              {(t.status === "active" || t.status === "completed") && (
                <div className="space-y-4">
                  {myActiveMatchId && (
                    <Link
                      href={`/game/${myActiveMatchId}`}
                      className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-gold-400 to-amber-500 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Play Your Live Bracket Match Now!
                    </Link>
                  )}

                  {t.champion && (
                    <div className="rounded-2xl bg-gradient-to-r from-gold-500/20 to-amber-600/20 border border-gold-400/50 p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Crown className="w-6 h-6 text-gold-400 shrink-0" />
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-gold-300 font-black">
                            Tournament Champion
                          </p>
                          <p className="text-sm font-black text-white">{t.champion.username}</p>
                        </div>
                      </div>
                      <span className="text-xs font-black text-gold-300">
                        +{t.prizeCoins.toLocaleString()} Coins
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(t.rounds || []).map((round) => (
                      <div
                        key={round.roundNumber}
                        className="rounded-2xl bg-royal-950/75 border border-white/10 p-3 space-y-2.5"
                      >
                        <p className="text-[11px] uppercase tracking-widest font-black text-gold-300">
                          Round {round.roundNumber} • {round.name}
                        </p>
                        {round.matches.map((m) => (
                          <div
                            key={m.slot}
                            className="rounded-xl bg-royal-900 border border-white/10 p-2.5 space-y-1.5 text-xs"
                          >
                            <div
                              className={`flex items-center justify-between ${
                                m.winner?.userId === m.playerA?.userId
                                  ? "text-emerald-300 font-black"
                                  : "text-slate-200 font-semibold"
                              }`}
                            >
                              <span className="truncate">
                                {m.playerA ? m.playerA.username : "TBD"}
                              </span>
                              {m.winner?.userId === m.playerA?.userId && <span>👑</span>}
                            </div>
                            <div className="h-px bg-white/10" />
                            <div
                              className={`flex items-center justify-between ${
                                m.winner?.userId === m.playerB?.userId
                                  ? "text-emerald-300 font-black"
                                  : "text-slate-200 font-semibold"
                              }`}
                            >
                              <span className="truncate">
                                {m.playerB ? m.playerB.username : "TBD"}
                              </span>
                              {m.winner?.userId === m.playerB?.userId && <span>👑</span>}
                            </div>
                            {m.status === "active" && m.matchId && (
                              <Link
                                href={`/game/${m.matchId}`}
                                className="block text-center mt-1 py-1 rounded-lg bg-gold-500/20 border border-gold-400/40 text-gold-300 font-bold text-[11px]"
                              >
                                Open Match →
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
