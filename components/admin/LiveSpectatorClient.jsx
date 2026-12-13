"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { io } from "socket.io-client";
import {
  AlertTriangle,
  Eye,
  Film,
  Flag,
  Pause,
  Play,
  ShieldAlert,
  StopCircle,
  UserX,
  Wifi,
  WifiOff,
} from "lucide-react";
import LudoBoard from "@/components/board/LudoBoard";
import RoyalDice from "@/components/dice/RoyalDice";
import AvatarBadge from "@/components/common/AvatarBadge";
import { COLOR_THEMES } from "@/lib/game-rules";
import {
  cancelMatchAdminAction,
  disconnectPlayerAdminAction,
  flagSuspiciousMatchAction,
  pauseMatchAdminAction,
  resumeMatchAdminAction,
} from "@/actions/admin-controls";
import { fetchSpectatorMatchAction } from "@/actions/online-fallback";

export default function LiveSpectatorClient({
  matchId,
  roomCode,
  initialState,
  initialEvents = [],
  initialDiceLogs = [],
  canModerate = false,
}) {
  const router = useRouter();
  const [gameState, setGameState] = useState(initialState);
  const [events, setEvents] = useState(initialEvents);
  const [diceLogs, setDiceLogs] = useState(initialDiceLogs);
  const [connected, setConnected] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [showInspector, setShowInspector] = useState(false);

  useEffect(() => {
    const socket = io({
      path: "/socket.io",
      withCredentials: true,
      auth: { mode: "admin_spectator" },
      reconnection: true,
    });

    const subscribe = () => {
      socket.emit("admin:watch_match", { matchId }, (res) => {
        if (res?.ok) {
          if (res.state) setGameState(res.state);
          if (res.events) setEvents(res.events);
          if (res.diceLogs) setDiceLogs(res.diceLogs);
        } else if (res?.error) {
          setFeedback(res.error);
        }
      });
    };

    socket.on("connect", () => {
      setConnected(true);
      subscribe();
    });
    socket.on("disconnect", () => setConnected(false));

    socket.on("spectator:state", ({ state }) => {
      if (!state) return;
      setGameState(state);
      if (state.lastEvent) {
        setEvents((prev) => [
          ...prev.slice(-49),
          {
            seq: state.moveSeq,
            type: state.lastEvent.type,
            actorName: state.lastEvent.actorName || "",
            color: state.lastEvent.color || null,
            payload: { message: state.lastEvent.message, diceValue: state.lastEvent.diceValue },
            createdAt: new Date(state.lastEvent.timestamp || Date.now()).toISOString(),
          },
        ]);
        if (
          ["DICE_ROLLED", "NO_MOVES", "THREE_SIXES_FORFEIT"].includes(state.lastEvent.type) &&
          state.lastEvent.diceValue
        ) {
          setDiceLogs((prev) => [
            ...prev.slice(-49),
            {
              seq: state.moveSeq,
              username: state.lastEvent.actorName || "Player",
              color: state.lastEvent.color,
              diceValue: state.lastEvent.diceValue,
              rngSource: state.lastEvent.rngSource || "crypto.randomInt",
              isTestRoom: Boolean(state.isTestRoom),
              createdAt: new Date(state.lastEvent.timestamp || Date.now()).toISOString(),
            },
          ]);
        }
      }
    });

    return () => socket.disconnect();
  }, [matchId]);

  // Serverless Read-Only Spectator Polling Fallback when Socket.IO is unavailable (e.g. Vercel)
  useEffect(() => {
    if (connected) return;
    const id = setInterval(async () => {
      const res = await fetchSpectatorMatchAction(matchId);
      if (res?.ok) {
        if (res.state) setGameState(res.state);
        if (res.events) setEvents(res.events);
        if (res.diceLogs) setDiceLogs(res.diceLogs);
      }
    }, 2000);
    return () => clearInterval(id);
  }, [connected, matchId]);

  const activePlayer = gameState?.players?.[gameState.turnIndex] || null;

  async function runModAction(label, fn) {
    if (!window.confirm(`Confirm Admin Action: ${label}?`)) return;
    setBusy(true);
    setFeedback("");
    const res = await fn();
    setBusy(false);
    if (res.ok) {
      setFeedback(`Done: ${label}`);
      setReason("");
      router.refresh();
    } else {
      setFeedback(res.error || "Action failed.");
    }
  }

  return (
    <div className="space-y-5">
      {/* Read-Only Spectator Header */}
      <div className="rounded-3xl bg-royal-900 border border-gold-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
              <Eye className="w-3 h-3" />
              READ-ONLY LIVE SPECTATOR
            </span>
            {gameState?.isTestRoom && (
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-500 text-royal-950">
                TEST MODE ROOM
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                connected ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
              }`}
            >
              {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {connected ? "Live Stream" : "Connecting"}
            </span>
          </div>
          <h1 className="text-lg font-black text-white font-mono">
            Match {matchId} {roomCode ? `• Room ${roomCode}` : ""}
          </h1>
          <p className="text-xs text-slate-400">
            Status: <strong className="uppercase text-gold-300">{gameState?.status}</strong> • Mode:{" "}
            <strong className="uppercase">{gameState?.mode}</strong> • Turn #{gameState?.turnNumber}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/admin/matches/${matchId}/replay`}
            className="px-3.5 py-2 rounded-xl bg-purple-500/20 border border-purple-400/40 text-purple-200 text-xs font-extrabold flex items-center gap-1.5"
          >
            <Film className="w-4 h-4" />
            Match Replay
          </Link>
          <button
            type="button"
            onClick={() => setShowInspector((s) => !s)}
            className="px-3.5 py-2 rounded-xl bg-royal-800 border border-white/10 text-xs font-bold text-slate-200"
          >
            {showInspector ? "Hide JSON" : "Inspect State"}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-gold-500/15 border border-gold-400/40 px-4 py-2.5 text-xs font-bold text-gold-200">
          {feedback}
        </div>
      )}

      {/* Main Grid: Read-Only Board Left + Controls, Players & Audit Logs Right */}
      <div className="grid grid-cols-1 xl:grid-cols-[520px_1fr] gap-5 items-start">
        <div className="space-y-4">
          {/* STRICTLY READ-ONLY BOARD (canSelectToken=false, no onSelectToken) */}
          <LudoBoard gameState={gameState} canSelectToken={false} />

          {/* Current Dice & Turn Readout */}
          <div className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-widest text-gold-300 font-bold">
                Current Turn (Read-Only)
              </p>
              <p className="text-sm font-black text-white">
                {activePlayer?.username || "—"} ({activePlayer?.color?.toUpperCase() || "—"})
              </p>
              <p className="text-xs text-slate-300">
                {gameState?.lastEvent?.message || "Waiting for event..."}
              </p>
            </div>
            <RoyalDice
              value={gameState?.diceValue || 6}
              canRoll={false}
              accentColor={activePlayer?.color || "red"}
              label="SPECTATING"
            />
          </div>
        </div>

        <div className="space-y-4">
          {/* Players & Live Connection Status */}
          <section className="rounded-3xl bg-royal-900 border border-white/10 p-4 space-y-3">
            <h2 className="text-xs uppercase tracking-widest font-black text-gold-300">
              Match Players & Connection Status
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(gameState?.players || []).map((p, idx) => {
                const theme = COLOR_THEMES[p.color] || COLOR_THEMES.red;
                return (
                  <div
                    key={p.userId}
                    className={`rounded-2xl p-3 border flex items-center justify-between gap-2 ${
                      idx === gameState.turnIndex
                        ? "bg-royal-800 border-gold-400/60"
                        : "bg-royal-950/70 border-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarBadge avatar={p.avatar} size="xs" online={p.isConnected !== false} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{p.username}</p>
                        <p className="text-[10px] text-slate-400 font-mono">
                          <span style={{ color: theme.light }}>{theme.label}</span> • {p.playerId} •
                          🏠 {p.finishedCount}/4 • ⚔️ {p.captures}
                        </p>
                      </div>
                    </div>

                    {canModerate && !p.isBot && gameState.status === "active" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runModAction(`Disconnect ${p.username}`, () =>
                            disconnectPlayerAdminAction(matchId, p.userId, reason || "Disruptive conduct")
                          )
                        }
                        className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 shrink-0"
                        title="Disconnect disruptive player"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Authorized Admin Moderation Control Panel */}
          {canModerate && (
            <section className="rounded-3xl bg-royal-900 border border-amber-400/35 p-4 space-y-3">
              <h2 className="text-xs uppercase tracking-widest font-black text-amber-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Authorized Match Moderation Controls (Audit Logged)
              </h2>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter moderation reason (required for cancel / pause / flag)..."
                className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2 text-xs text-white"
              />
              <div className="flex flex-wrap gap-2">
                {gameState?.status === "active" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runModAction("Pause Match", () =>
                        pauseMatchAdminAction(matchId, reason || "Moderation review")
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-amber-500 text-royal-950 font-extrabold text-xs flex items-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause Match
                  </button>
                )}
                {gameState?.status === "paused" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runModAction("Resume Match", () => resumeMatchAdminAction(matchId))
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 text-royal-950 font-extrabold text-xs flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume Match
                  </button>
                )}
                {["active", "paused"].includes(gameState?.status) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runModAction("Cancel Match", () =>
                        cancelMatchAdminAction(matchId, reason || "Cancelled by moderator")
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white font-extrabold text-xs flex items-center gap-1.5"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    Cancel Match
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runModAction("Flag Suspicious Activity", () =>
                      flagSuspiciousMatchAction(
                        matchId,
                        activePlayer?.username || "Match",
                        reason || "Suspicious play flagged by Admin"
                      )
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-xs flex items-center gap-1.5"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Flag Suspicious
                </button>
              </div>
            </section>
          )}

          {/* Verifiable Dice Audit History */}
          <section className="rounded-3xl bg-royal-900 border border-white/10 p-4 space-y-2.5">
            <h2 className="text-xs uppercase tracking-widest font-black text-gold-300">
              Verifiable Dice Audit History ({diceLogs.length})
            </h2>
            <div className="max-h-48 overflow-y-auto space-y-1.5 text-xs">
              {diceLogs.length === 0 ? (
                <p className="text-slate-500">No dice rolls recorded yet.</p>
              ) : (
                [...diceLogs].reverse().map((d, i) => (
                  <div
                    key={`${d.seq}-${i}`}
                    className="rounded-xl bg-royal-950/70 border border-white/5 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono text-slate-500 mr-2">#{d.seq}</span>
                      <span className="font-bold text-white">{d.username}</span>{" "}
                      <span className="text-gold-300 font-black">rolled {d.diceValue}</span>
                    </div>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                        d.rngSource === "ADMIN_TEST_MODE"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {d.rngSource}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Live Move & Event Timeline */}
          <section className="rounded-3xl bg-royal-900 border border-white/10 p-4 space-y-2.5">
            <h2 className="text-xs uppercase tracking-widest font-black text-gold-300">
              Match Event Timeline ({events.length})
            </h2>
            <div className="max-h-52 overflow-y-auto space-y-1.5 text-xs">
              {events.length === 0 ? (
                <p className="text-slate-500">No events recorded yet.</p>
              ) : (
                [...events].reverse().map((ev, i) => (
                  <div
                    key={`${ev.seq}-${i}`}
                    className="rounded-xl bg-royal-950/70 border border-white/5 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-slate-200">
                      <span className="font-mono text-gold-400 mr-1.5">[{ev.type}]</span>
                      {ev.payload?.message || `${ev.actorName || "System"}`}
                    </span>
                    <span className="text-[10px] text-slate-500 shrink-0">seq {ev.seq}</span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Raw Game State Inspector */}
          {showInspector && (
            <section className="rounded-3xl bg-royal-950 border border-white/15 p-4 space-y-2">
              <p className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Live Authoritative Game State Snapshot
              </p>
              <pre className="text-[11px] text-slate-300 overflow-x-auto max-h-64">
                {JSON.stringify(gameState, null, 2)}
              </pre>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
