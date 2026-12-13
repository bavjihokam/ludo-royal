"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { io } from "socket.io-client";
import {
  AlertTriangle,
  Crosshair,
  Dices,
  Eye,
  Film,
  Flag,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  StopCircle,
  Unlock,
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
  enableAdminBoardControlAction,
  flagSuspiciousMatchAction,
  pauseMatchAdminAction,
  resumeMatchAdminAction,
  setAdminActiveTurnAction,
  setAdminTokenPositionAction,
  setTestRoomDiceAdminAction,
} from "@/actions/admin-controls";
import { fetchSpectatorMatchAction } from "@/actions/online-fallback";

const POSITION_PRESETS = [
  { label: "Yard (-1)", pos: -1 },
  { label: "Start (0)", pos: 0 },
  { label: "Star (8)", pos: 8 },
  { label: "Mid (21)", pos: 21 },
  { label: "Far (34)", pos: 34 },
  { label: "Near Home (47)", pos: 47 },
  { label: "Home Col (51)", pos: 51 },
  { label: "Finish (56)", pos: 56 },
];

export default function LiveSpectatorClient({
  matchId,
  roomCode,
  initialState,
  initialEvents = [],
  initialDiceLogs = [],
  canModerate = false,
  canDiceControl = false,
  isSuperAdmin = false,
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

  // Live Board Control states (Dice + Goti Position + Turn)
  const [diceTargetUserId, setDiceTargetUserId] = useState("");
  const [gotiUserId, setGotiUserId] = useState(initialState?.players?.[0]?.userId || "");
  const [gotiTokenIdx, setGotiTokenIdx] = useState(0);
  const [gotiPos, setGotiPos] = useState(0);

  useEffect(() => {
    const isVercelHost =
      typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app");
    if (isVercelHost) {
      setConnected(false);
      return;
    }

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
      if (res.state) setGameState(res.state);
      setFeedback(`Done: ${label}`);
      setReason("");
      router.refresh();
    } else {
      setFeedback(res.error || "Action failed.");
    }
  }

  const isBoardControlUnlocked = Boolean(gameState?.isTestRoom && gameState?.testMode);
  const selectedGotiPlayer =
    (gameState?.players || []).find((p) => String(p.userId) === String(gotiUserId)) ||
    gameState?.players?.[0] ||
    null;

  async function handleSetLiveDice(val) {
    setBusy(true);
    setFeedback("");
    const res = await setTestRoomDiceAdminAction({
      matchId,
      targetUserId: diceTargetUserId || null,
      diceValue: val,
      confirmed: true,
    });
    setBusy(false);
    if (res.ok) {
      if (res.state) setGameState(res.state);
      setFeedback(`Next dice queued as ${val}!`);
      router.refresh();
    } else {
      setFeedback(res.error || "Could not queue dice.");
    }
  }

  async function handleMoveGoti(overridePos) {
    if (!selectedGotiPlayer) return;
    const posToApply = overridePos !== undefined ? Number(overridePos) : Number(gotiPos);
    setBusy(true);
    setFeedback("");
    const res = await setAdminTokenPositionAction({
      matchId,
      targetUserId: selectedGotiPlayer.userId,
      tokenIndex: gotiTokenIdx,
      newPos: posToApply,
    });
    setBusy(false);
    if (res.ok) {
      if (res.state) setGameState(res.state);
      setGotiPos(posToApply);
      setFeedback(
        `Moved ${selectedGotiPlayer.username}'s Goti #${gotiTokenIdx + 1} → position ${posToApply}!`
      );
      router.refresh();
    } else {
      setFeedback(res.error || "Could not move token.");
    }
  }

  async function handleSwitchTurn(targetUid, username) {
    setBusy(true);
    setFeedback("");
    const res = await setAdminActiveTurnAction({ matchId, targetUserId: targetUid });
    setBusy(false);
    if (res.ok) {
      if (res.state) setGameState(res.state);
      setFeedback(`Active turn switched to ${username}!`);
      router.refresh();
    } else {
      setFeedback(res.error || "Could not switch turn.");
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

          {/* FULL LIVE BOARD CONTROL PANEL (Dice + Goti Position + Turn) */}
          {(canDiceControl || isSuperAdmin) && ["active", "paused"].includes(gameState?.status) && (
            <section className="rounded-3xl bg-gradient-to-br from-purple-950/70 via-royal-900 to-royal-950 border-2 border-purple-400/45 p-4 space-y-4 shadow-royal">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs uppercase tracking-widest font-black text-purple-200 flex items-center gap-1.5">
                  <Dices className="w-4 h-4 text-gold-400" />
                  Live Board Control (Dice + Goti Position)
                </h2>
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                    isBoardControlUnlocked
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                      : "bg-amber-500/20 text-amber-300 border border-amber-400/40"
                  }`}
                >
                  {isBoardControlUnlocked ? "Control Active (Visible Test Mode)" : "Locked on Public Match"}
                </span>
              </div>

              {!isBoardControlUnlocked ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300">
                    Public matches stay fair by default. To take full board control (set dice 1–6 &
                    move any goti live), enable <strong>Visible Admin Control / Test Mode</strong> —
                    all players will see the Test Mode banner and leaderboard points will be
                    excluded.
                  </p>
                  {isSuperAdmin ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runModAction(
                          "Enable Visible Admin Board Control (switches match to non-competitive Test Mode)",
                          () =>
                            enableAdminBoardControlAction(
                              matchId,
                              reason || "Super Admin live board control"
                            )
                        )
                      }
                      className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-black text-xs flex items-center justify-center gap-2 active:scale-95 transition"
                    >
                      <Unlock className="w-4 h-4" />
                      Enable Live Board Control (Visible Test Mode)
                    </button>
                  ) : (
                    <p className="text-[11px] text-amber-300 font-bold">
                      Only SUPER_ADMIN can unlock board control on a live match.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 1. SET DICE RESULT (1-6) */}
                  <div className="rounded-2xl bg-royal-950/80 border border-white/10 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-black text-gold-300 flex items-center gap-1.5">
                        <Dices className="w-3.5 h-3.5" />
                        1. Set Next Dice Number (1–6)
                      </p>
                      {gameState?.queuedTestDice?.value && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-royal-950">
                          Queued: {gameState.queuedTestDice.value}
                        </span>
                      )}
                    </div>
                    <select
                      value={diceTargetUserId}
                      onChange={(e) => setDiceTargetUserId(e.target.value)}
                      className="w-full rounded-xl bg-royal-900 border border-white/15 px-3 py-2 text-xs text-white"
                    >
                      <option value="">Any Next Roll (Current Turn)</option>
                      {(gameState?.players || []).map((p) => (
                        <option key={p.userId} value={p.userId}>
                          Only for {p.username} ({p.color.toUpperCase()})
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-6 gap-1.5">
                      {[1, 2, 3, 4, 5, 6].map((num) => (
                        <button
                          key={num}
                          type="button"
                          disabled={busy}
                          onClick={() => handleSetLiveDice(num)}
                          className={`py-2.5 rounded-xl font-black text-sm border active:scale-95 transition ${
                            gameState?.queuedTestDice?.value === num
                              ? "bg-gold-400 text-royal-950 border-gold-200 shadow-gold"
                              : "bg-royal-800 hover:bg-royal-700 text-white border-white/15"
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. MOVE ANY GOTI (TOKEN) POSITION */}
                  <div className="rounded-2xl bg-royal-950/80 border border-white/10 p-3.5 space-y-3">
                    <p className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5" />
                      2. Change Any Goti (Token) Position Live
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={selectedGotiPlayer?.userId || ""}
                        onChange={(e) => {
                          setGotiUserId(e.target.value);
                          const pl = (gameState?.players || []).find(
                            (p) => String(p.userId) === e.target.value
                          );
                          if (pl) setGotiPos(pl.tokens?.[gotiTokenIdx] ?? -1);
                        }}
                        className="w-full rounded-xl bg-royal-900 border border-white/15 px-3 py-2 text-xs text-white"
                      >
                        {(gameState?.players || []).map((p) => (
                          <option key={p.userId} value={p.userId}>
                            {p.username} ({p.color.toUpperCase()})
                          </option>
                        ))}
                      </select>

                      <div className="grid grid-cols-4 gap-1">
                        {[0, 1, 2, 3].map((idx) => {
                          const cur = selectedGotiPlayer?.tokens?.[idx] ?? -1;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setGotiTokenIdx(idx);
                                setGotiPos(cur);
                              }}
                              className={`py-1.5 px-1 rounded-xl text-[10px] font-black border transition ${
                                gotiTokenIdx === idx
                                  ? "bg-cyan-500 text-royal-950 border-cyan-300"
                                  : "bg-royal-900 text-slate-300 border-white/10"
                              }`}
                            >
                              #{idx + 1}
                              <span className="block text-[9px] opacity-80">({cur})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quick Position Presets */}
                    <div className="flex flex-wrap gap-1.5">
                      {POSITION_PRESETS.map((preset) => (
                        <button
                          key={preset.pos}
                          type="button"
                          disabled={busy}
                          onClick={() => handleMoveGoti(preset.pos)}
                          className="px-2.5 py-1 rounded-lg bg-royal-800 hover:bg-royal-700 border border-white/10 text-[10px] font-bold text-slate-200 active:scale-95 transition"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    {/* Exact Step Slider (-1 Yard to 56 Home) */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[11px] font-bold text-slate-300">
                        <span>Exact Step Position</span>
                        <span className="text-cyan-300 font-mono">
                          {gotiPos === -1
                            ? "-1 (Base Yard)"
                            : gotiPos === 56
                              ? "56 (Finished Home)"
                              : gotiPos >= 51
                                ? `${gotiPos} (Home Column)`
                                : `${gotiPos} (Main Track)`}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-1}
                        max={56}
                        value={gotiPos}
                        onChange={(e) => setGotiPos(Number(e.target.value))}
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleMoveGoti()}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 text-royal-950 font-black text-xs active:scale-95 transition"
                    >
                      Move Goti #{gotiTokenIdx + 1} to Position {gotiPos}
                    </button>
                  </div>

                  {/* 3. SWITCH ACTIVE TURN */}
                  <div className="rounded-2xl bg-royal-950/80 border border-white/10 p-3.5 space-y-2">
                    <p className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5" />
                      3. Switch Active Turn
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(gameState?.players || []).map((p, idx) => (
                        <button
                          key={p.userId}
                          type="button"
                          disabled={busy}
                          onClick={() => handleSwitchTurn(p.userId, p.username)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border active:scale-95 transition ${
                            idx === gameState.turnIndex
                              ? "bg-emerald-500 text-royal-950 border-emerald-300"
                              : "bg-royal-800 text-slate-200 border-white/10 hover:bg-royal-700"
                          }`}
                        >
                          {p.username} ({p.color})
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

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
