"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { io } from "socket.io-client";
import {
  ArrowLeft,
  Bot,
  Crown,
  Flag,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Smile,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import LudoBoard from "./LudoBoard";
import WinnerShareCard from "./WinnerShareCard";
import RoyalDice from "@/components/dice/RoyalDice";
import AvatarBadge from "@/components/common/AvatarBadge";
import ConfettiOverlay from "@/components/common/ConfettiOverlay";
import { useLang } from "@/components/common/LanguageProvider";
import LiveCommsPanel from "@/components/comms/LiveCommsPanel";
import { COLOR_THEMES } from "@/lib/game-rules";
import { getProfileFrameRing } from "@/lib/cosmetics";
import { soundManager } from "@/lib/sound";
import {
  enforceTurnTimeoutAction,
  moveTokenServerAction,
  rollDiceServerAction,
  runBotStepServerAction,
  submitReportAction,
} from "@/actions/game";
import {
  fetchLiveMatchStateAction,
  forfeitMatchServerAction,
} from "@/actions/online-fallback";
import { requestRematchAction, sendMatchReactionAction } from "@/actions/features";

const REACTION_EMOJIS = ["😂", "🔥", "👑", "👏", "🍅", "😱", "🎲", "❤️"];

function CornerPlayerPill({
  player,
  color,
  isTurn,
  isSpeaking = false,
  targetTokens = 4,
  align = "left",
  secondsLeft = 0,
  totalTurnSec = 20,
}) {
  const theme = COLOR_THEMES[color] || COLOR_THEMES.red;
  if (!player) {
    return (
      <div className="rounded-xl px-2.5 py-1.5 bg-royal-900/40 border border-white/5 opacity-45 flex items-center gap-2 min-w-0">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: theme.hex }}
        />
        <span className="text-xs text-slate-500 font-semibold truncate">Empty Seat</span>
      </div>
    );
  }

  const showRing = isTurn && secondsLeft > 0 && totalTurnSec > 0;
  const pct = showRing ? Math.max(0, Math.min(1, secondsLeft / totalTurnSec)) : 1;
  const ringStroke = secondsLeft <= 5 ? "#EF4444" : secondsLeft <= 9 ? "#F59E0B" : "#FACC15";
  const circumference = 2 * Math.PI * 18;

  return (
    <div
      className={`rounded-xl px-2.5 py-1.5 border transition flex items-center gap-2 min-w-0 ${
        align === "right" ? "flex-row-reverse text-right" : ""
      } ${
        isSpeaking
          ? "bg-emerald-950/90 border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.45)]"
          : isTurn
            ? "bg-royal-800 border-gold-400 shadow-gold"
            : "bg-royal-900/85 border-white/10"
      }`}
    >
      <div className="relative shrink-0">
        <AvatarBadge avatar={player.avatar} size="xs" online={player.isConnected !== false} />
        {showRing && (
          <svg
            className="pointer-events-none absolute -inset-1 w-[calc(100%+8px)] h-[calc(100%+8px)] -rotate-90"
            viewBox="0 0 40 40"
          >
            <circle cx="20" cy="20" r="18" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
            <circle
              cx="20"
              cy="20"
              r="18"
              fill="none"
              stroke={ringStroke}
              strokeWidth="3"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - pct)}
              strokeLinecap="round"
              style={{ transition: "stroke-dashoffset 0.45s linear" }}
            />
          </svg>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-extrabold text-white truncate flex items-center gap-1">
          {align === "right" && <span className="flex-1" />}
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: theme.hex }}
          />
          <span className="truncate">{player.username}</span>
          {player.team && (
            <span className="text-[9px] font-black uppercase px-1.5 py-0.2 rounded bg-gold-500/20 text-gold-300 shrink-0">
              T{player.team}
            </span>
          )}
          {player.isBot && <Bot className="w-3 h-3 text-cyan-300 shrink-0" />}
          {isSpeaking && <Mic className="w-3 h-3 text-emerald-400 animate-pulse shrink-0" />}
        </p>
        <p className="text-[11px] text-slate-300 font-semibold">
          🏠 {player.finishedCount}/{targetTokens} • ⚔️ {player.captures}
          {player.missedTurns > 0 && !player.isBot ? ` • ⚠️${player.missedTurns}/3` : ""}
          {showRing ? ` • ${secondsLeft}s` : ""}
        </p>
      </div>
    </div>
  );
}

export default function GameArena({ initialMatch, currentUser }) {
  const router = useRouter();
  const { t } = useLang();
  const matchId = initialMatch.matchId;
  const isRealtimeMode = ["online", "private", "quick"].includes(initialMatch.mode);

  const [gameState, setGameState] = useState(initialMatch.gameState);
  const [rolling, setRolling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [socketConnected, setSocketConnected] = useState(!isRealtimeMode);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);
  const [commsTab, setCommsTab] = useState("chat");
  const [commsStatus, setCommsStatus] = useState({
    voiceJoined: false,
    voiceConnecting: false,
    micMuted: false,
    voicePeerCount: 0,
    unreadCount: 0,
    speakingIds: {},
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState([]);
  const [rematchBusy, setRematchBusy] = useState(false);
  const [rematchOffer, setRematchOffer] = useState(
    initialMatch.rematchMatchId ? { newMatchId: initialMatch.rematchMatchId, requestedBy: "Opponent" } : null
  );
  const [smartAutoMove, setSmartAutoMove] = useState(true);
  const [confettiState, setConfettiState] = useState({ key: 0, intensity: "big" });

  const socketRef = useRef(null);
  const commsControlsRef = useRef(null);
  const botBusyRef = useRef(false);
  const timeoutBusyRef = useRef(false);
  const lastConfettiSeqRef = useRef(0);
  const seenReactionIdsRef = useRef(new Set());

  const spawnFloatingReaction = useCallback((reaction) => {
    if (!reaction?.id || seenReactionIdsRef.current.has(reaction.id)) return;
    seenReactionIdsRef.current.add(reaction.id);
    const leftPct = 20 + Math.floor(Math.random() * 60);
    const item = { ...reaction, leftPct };
    setFloatingReactions((prev) => [...prev.slice(-8), item]);
    soundManager.play("safe");
    setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 2500);
  }, []);

  useEffect(() => {
    setSoundOn(soundManager.getPrefs().soundEnabled);
    try {
      const savedAuto = localStorage.getItem("lr_smart_automove");
      if (savedAuto === "0") setSmartAutoMove(false);
      else if (currentUser.settings?.autoMoveSingle === false && savedAuto !== "1") setSmartAutoMove(false);
    } catch {
      // ignore storage errors
    }
  }, [currentUser.settings?.autoMoveSingle]);

  // Trigger Royal Confetti on Win or Home Entry
  useEffect(() => {
    if (!gameState?.moveSeq || gameState.moveSeq === lastConfettiSeqRef.current) return;
    const evType = gameState.lastEvent?.type;
    if (evType === "GAME_WON" || gameState.status === "finished") {
      lastConfettiSeqRef.current = gameState.moveSeq;
      setConfettiState({ key: Date.now(), intensity: "big" });
    } else if (evType === "TOKEN_HOME") {
      lastConfettiSeqRef.current = gameState.moveSeq;
      setConfettiState({ key: Date.now(), intensity: "mini" });
    }
  }, [gameState?.moveSeq, gameState?.lastEvent?.type, gameState?.status]);

  // Socket.IO Connection for Online / Private / Quick Modes (with Serverless Cloud Sync Fallback)
  const [cloudPolling, setCloudPolling] = useState(false);

  useEffect(() => {
    if (!isRealtimeMode) return;

    // On Vercel serverless deployments, skip the 2.2s Socket.IO handshake timeout and start Cloud Sync instantly!
    const isVercelHost =
      typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app");
    if (isVercelHost) {
      setSocketConnected(false);
      setCloudPolling(true);
      return;
    }

    const socket = io({
      path: "/socket.io",
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 3,
      timeout: 3500,
    });
    socketRef.current = socket;

    const fallbackTimer = setTimeout(() => {
      if (!socket.connected) setCloudPolling(true);
    }, 2200);

    const joinMatch = () => {
      socket.emit("match:join", { matchId }, (res) => {
        if (res?.ok && res.state) {
          setGameState(res.state);
          setErrorMsg("");
        } else if (res?.error) {
          setErrorMsg(res.error);
        }
      });
    };

    socket.on("connect", () => {
      clearTimeout(fallbackTimer);
      setSocketConnected(true);
      setCloudPolling(false);
      joinMatch();
    });
    socket.on("connect_error", () => setCloudPolling(true));
    socket.on("disconnect", () => setSocketConnected(false));

    socket.on("match:state", ({ state }) => {
      if (state) {
        setGameState(state);
        setRolling(false);
        setBusy(false);
      }
    });

    socket.on("match:reaction_burst", (reaction) => {
      spawnFloatingReaction(reaction);
    });

    socket.on("match:rematch_ready", ({ newMatchId, requestedBy }) => {
      if (newMatchId) {
        soundManager.play("safe");
        setRematchOffer({ newMatchId, requestedBy: requestedBy || "Opponent" });
      }
    });

    return () => {
      clearTimeout(fallbackTimer);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isRealtimeMode, matchId, spawnFloatingReaction]);

  // Serverless Cloud Polling Fallback for Online/Private matches on Vercel (Fast 850ms with in-flight guard)
  useEffect(() => {
    if (!isRealtimeMode || socketConnected || !cloudPolling) return;
    let inFlight = false;
    const poll = async () => {
      if (inFlight || (typeof document !== "undefined" && document.hidden)) return;
      inFlight = true;
      try {
        const res = await fetchLiveMatchStateAction(matchId);
        if (res?.ok && res.state) {
          setGameState((prev) => (res.state.moveSeq >= (prev?.moveSeq || 0) ? res.state : prev));
          if (Array.isArray(res.recentReactions)) {
            const cutoff = Date.now() - 8000;
            for (const r of res.recentReactions) {
              if (r.timestamp >= cutoff) spawnFloatingReaction(r);
            }
          }
          if (res.rematchMatchId) {
            setRematchOffer((prev) =>
              prev?.newMatchId === res.rematchMatchId
                ? prev
                : { newMatchId: res.rematchMatchId, requestedBy: "Opponent" }
            );
          }
        }
      } finally {
        inFlight = false;
      }
    };
    poll();
    const id = setInterval(poll, 850);
    return () => clearInterval(id);
  }, [isRealtimeMode, socketConnected, cloudPolling, matchId, spawnFloatingReaction]);

  // Countdown Timer Display + Automatic Server-Authoritative AFK Timeout Enforcement
  const totalTurnSec = Math.max(10, Math.round((gameState?.turnTimeoutMs || 20000) / 1000));
  useEffect(() => {
    if (!gameState?.turnDeadline || gameState.status !== "active") {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((gameState.turnDeadline - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem === 0 && isRealtimeMode && !timeoutBusyRef.current) {
        timeoutBusyRef.current = true;
        enforceTurnTimeoutAction(matchId)
          .then((res) => {
            if (res?.ok && res.state) {
              setGameState((prev) => (res.state.moveSeq >= (prev?.moveSeq || 0) ? res.state : prev));
            }
          })
          .finally(() => {
            setTimeout(() => {
              timeoutBusyRef.current = false;
            }, 1200);
          });
      }
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [gameState?.turnDeadline, gameState?.status, isRealtimeMode, matchId]);

  // AI Turn Driver (Natural Human-Like Pacing: 850ms roll think + 500ms visible dice tumble, 750ms move think)
  useEffect(() => {
    if ((isRealtimeMode && socketConnected) || !gameState || gameState.status !== "active") return;
    const active = gameState.players[gameState.turnIndex];
    if (!active || !active.isBot) return;
    if (botBusyRef.current) return;

    botBusyRef.current = true;
    const isRollPhase = gameState.phase === "ROLL";
    const delay = isRollPhase ? 850 : 750;
    const timer = setTimeout(async () => {
      try {
        const started = Date.now();
        if (isRollPhase) {
          setRolling(true);
          soundManager.play("dice");
        }
        const res = await runBotStepServerAction(matchId);
        if (isRollPhase) {
          const waitMore = Math.max(0, 500 - (Date.now() - started));
          if (waitMore > 0) await new Promise((r) => setTimeout(r, waitMore));
        }
        setRolling(false);
        if (res?.ok && res.state) {
          setGameState(res.state);
        }
      } finally {
        botBusyRef.current = false;
      }
    }, delay);

    return () => {
      clearTimeout(timer);
      botBusyRef.current = false;
    };
  }, [gameState, isRealtimeMode, socketConnected, matchId]);

  const activePlayer = gameState?.players?.[gameState.turnIndex] || null;

  const isMyTurn = useMemo(() => {
    if (!gameState || gameState.status !== "active" || !activePlayer) return false;
    if (activePlayer.isBot) return false;
    if (gameState.mode === "local") return true;
    return String(activePlayer.userId) === String(currentUser.id);
  }, [gameState, activePlayer, currentUser.id]);

  const canRoll = isMyTurn && gameState.phase === "ROLL" && !busy && !rolling;
  const canMove = isMyTurn && gameState.phase === "MOVE" && !busy;

  const handleRoll = useCallback(async () => {
    if (!canRoll) return;
    const rollStart = Date.now();
    setBusy(true);
    setRolling(true);
    setErrorMsg("");
    soundManager.play("dice");

    if (isRealtimeMode && socketConnected && socketRef.current) {
      socketRef.current.emit("match:roll", { matchId }, (res) => {
        const waitMore = Math.max(0, 580 - (Date.now() - rollStart));
        setTimeout(() => {
          setRolling(false);
          setBusy(false);
          if (!res?.ok && res?.error) {
            setErrorMsg(res.error);
          }
        }, waitMore);
      });
    } else {
      const res = await rollDiceServerAction(matchId);
      const waitMore = Math.max(0, 580 - (Date.now() - rollStart));
      if (waitMore > 0) await new Promise((r) => setTimeout(r, waitMore));
      setRolling(false);
      setBusy(false);
      if (res?.ok && res.state) {
        setGameState(res.state);
      } else if (res?.error) {
        setErrorMsg(res.error);
      }
    }
  }, [canRoll, isRealtimeMode, socketConnected, matchId]);

  const handleSelectToken = useCallback(
    async (tokenIndex) => {
      if (!canMove) return;
      setBusy(true);
      setErrorMsg("");

      if (isRealtimeMode && socketConnected && socketRef.current) {
        socketRef.current.emit("match:move", { matchId, tokenIndex }, (res) => {
          setBusy(false);
          if (!res?.ok && res?.error) {
            setErrorMsg(res.error);
          }
        });
      } else {
        const res = await moveTokenServerAction(matchId, tokenIndex);
        setBusy(false);
        if (res?.ok && res.state) {
          setGameState(res.state);
        } else if (res?.error) {
          setErrorMsg(res.error);
        }
      }
    },
    [canMove, isRealtimeMode, socketConnected, matchId]
  );

  // Smart Auto-Move (Ludo King Style): natural 680ms pause after dice lands so player sees roll first!
  useEffect(() => {
    if (!canMove || !smartAutoMove) return;
    if (gameState.validMoves && gameState.validMoves.length === 1) {
      const onlyToken = gameState.validMoves[0];
      const t = setTimeout(() => {
        handleSelectToken(onlyToken);
      }, 680);
      return () => clearTimeout(t);
    }
  }, [
    canMove,
    gameState?.validMoves,
    gameState?.moveSeq,
    smartAutoMove,
    handleSelectToken,
  ]);

  function toggleSmartAutoMove() {
    const next = !smartAutoMove;
    setSmartAutoMove(next);
    soundManager.play("click");
    try {
      localStorage.setItem("lr_smart_automove", next ? "1" : "0");
    } catch {
      // ignore
    }
  }

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    soundManager.updatePrefs({ soundEnabled: next });
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen?.()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen?.()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  }

  async function handleSendReaction(emoji) {
    setReactionsOpen(false);
    const localReaction = {
      id: `loc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      userId: currentUser.id,
      username: currentUser.username,
      emoji,
      timestamp: Date.now(),
    };
    if (!isRealtimeMode) {
      spawnFloatingReaction(localReaction);
      return;
    }
    if (socketConnected && socketRef.current) {
      socketRef.current.emit("match:reaction", { matchId, emoji }, (res) => {
        if (res?.ok && res.reaction) spawnFloatingReaction(res.reaction);
      });
      return;
    }
    spawnFloatingReaction(localReaction);
    await sendMatchReactionAction({ matchId, emoji });
  }

  async function handleRematch() {
    if (rematchBusy) return;
    soundManager.play("click");
    setRematchBusy(true);
    const res = await requestRematchAction(matchId);
    setRematchBusy(false);
    if (res?.ok && res.matchId) {
      router.push(`/game/${res.matchId}`);
    } else if (res?.error) {
      setErrorMsg(res.error);
    }
  }

  async function handleForfeit() {
    if (!window.confirm(t("forfeitConfirm"))) return;
    if (isRealtimeMode && socketConnected && socketRef.current) {
      socketRef.current.emit("match:forfeit", { matchId }, () => {
        router.push("/lobby");
      });
    } else if (isRealtimeMode) {
      await forfeitMatchServerAction(matchId);
      router.push("/lobby");
    } else {
      router.push("/");
    }
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
    setReportStatus("Sending...");
    const res = await submitReportAction({
      matchId,
      reportedUsername: reportTarget,
      reason: reportReason,
    });
    if (res.ok) {
      setReportStatus("Report submitted to Royal Admin.");
      setReportReason("");
      setTimeout(() => {
        setReportOpen(false);
        setReportStatus("");
      }, 1200);
    } else {
      setReportStatus(res.error || "Failed to submit report.");
    }
  }

  const activeTheme = COLOR_THEMES[activePlayer?.color || "red"];
  const byColor = useMemo(() => {
    const map = {};
    for (const p of gameState?.players || []) map[p.color] = p;
    return map;
  }, [gameState?.players]);

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-royal-950 text-white flex flex-col justify-between">
      <ConfettiOverlay triggerKey={confettiState.key} intensity={confettiState.intensity} />
      {/* Compact Full-Width Top Game Bar */}
      <header className="w-full max-w-full overflow-hidden px-2 py-2 bg-royal-900/95 border-b border-white/10 flex items-center justify-between gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => router.push(isRealtimeMode ? "/lobby" : "/")}
            className="w-9 h-9 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 flex items-center justify-center active:scale-95 transition shrink-0"
            aria-label="Leave Match"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-black text-gold-300 uppercase tracking-wide truncate">
                {gameState.mode === "ai"
                  ? t("vsComputer")
                  : gameState.mode === "local"
                    ? t("passAndPlay")
                    : gameState.mode === "private"
                      ? `Room ${initialMatch.roomCode || ""}`
                      : t("onlineRoyal")}
              </span>
              {gameState.variant === "rush" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black shrink-0">
                  ⚡ Rush
                </span>
              )}
              {gameState.variant === "magic" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-200 font-black shrink-0">
                  ✨ Magic
                </span>
              )}
              {gameState.variant === "team2v2" && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/20 text-purple-200 font-black shrink-0">
                  🤝 2v2
                </span>
              )}
              {isRealtimeMode && (
                <span
                  className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-bold shrink-0 ${
                    socketConnected
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-red-500/20 text-red-300"
                  }`}
                >
                  {socketConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  {socketConnected ? "Live" : "Sync"}
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-300 truncate">
              {gameState.lastEvent?.message || "Tap the die to roll!"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleSmartAutoMove}
            className={`px-2 h-8 sm:h-9 rounded-xl border text-[10px] font-black flex items-center justify-center active:scale-95 transition ${
              smartAutoMove
                ? "bg-gold-500/20 border-gold-400/50 text-gold-300"
                : "bg-royal-800 border-white/10 text-slate-400"
            }`}
            title="Smart Auto-Move (Auto-hop when only 1 valid move)"
          >
            {t("autoShort")}
          </button>
          <button
            type="button"
            onClick={toggleSound}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center text-slate-200 active:scale-95"
            aria-label="Toggle Sound"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center text-slate-200 active:scale-95"
            aria-label="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {isRealtimeMode && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCommsTab("voice");
                  setCommsOpen((o) => (commsTab === "voice" ? !o : true));
                }}
                className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center active:scale-95 ${
                  commsStatus.voiceJoined
                    ? commsStatus.micMuted
                      ? "bg-amber-500/20 border-amber-400 text-amber-300"
                      : "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                    : commsOpen && commsTab === "voice"
                      ? "bg-emerald-500/15 border-emerald-400/60 text-emerald-200"
                      : "bg-royal-800 border-white/10 text-slate-200"
                }`}
                aria-label="Live Voice Chat"
                title="Live Voice Chat"
              >
                {commsStatus.voiceJoined && commsStatus.micMuted ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className={`w-4 h-4 ${commsStatus.voiceJoined ? "animate-pulse" : ""}`} />
                )}
                {commsStatus.voicePeerCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-500 text-royal-950 text-[9px] font-black flex items-center justify-center">
                    {commsStatus.voicePeerCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCommsTab("chat");
                  setCommsOpen((o) => (commsTab === "chat" ? !o : true));
                }}
                className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center active:scale-95 ${
                  commsOpen && commsTab === "chat"
                    ? "bg-gold-500/20 border-gold-400 text-gold-300"
                    : "bg-royal-800 border-white/10 text-slate-200"
                }`}
                aria-label="Match Chat"
                title="Live Match Chat"
              >
                <MessageCircle className="w-4 h-4" />
                {commsStatus.unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                    {commsStatus.unreadCount}
                  </span>
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center text-slate-300 hover:text-amber-300 active:scale-95"
            title="Report Issue"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Banners (Error / TEST MODE / Admin Pause or Cancel) */}
      {errorMsg && (
        <div className="bg-red-600/95 text-white text-xs sm:text-sm font-bold text-center py-1.5 px-3">
          {errorMsg}
        </div>
      )}
      {(gameState.isTestRoom || gameState.testMode) && (
        <div className="bg-amber-500 text-royal-950 text-xs font-black text-center py-1.5 px-3 tracking-wide uppercase">
          🧪 TEST MODE ACTIVE — Non-Competitive Room
          {gameState.queuedTestDice?.value ? ` • Queued Dice: ${gameState.queuedTestDice.value}` : ""}
        </div>
      )}
      {gameState.status === "paused" && (
        <div className="bg-amber-600 text-white text-xs sm:text-sm font-extrabold text-center py-2 px-3">
          ⏸️ MATCH PAUSED BY ADMIN: {gameState.pauseReason || "Moderation review"}
        </div>
      )}
      {gameState.status === "cancelled" && (
        <div className="bg-red-700 text-white text-xs sm:text-sm font-extrabold text-center py-2 px-3">
          ⛔ MATCH CANCELLED BY ADMIN: {gameState.cancelReason || "Cancelled"}
        </div>
      )}

      {/* LUDO KING-STYLE FULL-SCREEN ARENA */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-1 sm:px-4 py-1.5 sm:py-3 flex flex-col lg:grid lg:grid-cols-[1fr_360px] lg:gap-6 items-center justify-between lg:justify-center">
        {/* Board Column (With Ludo King Top/Bottom Corner Player Bars on Mobile) */}
        <div className="relative w-full flex flex-col items-center justify-center gap-1.5">
          {/* Animated Flying Reactions Layer (Zero click interference) */}
          <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
            {floatingReactions.map((r) => (
              <div
                key={r.id}
                className="animate-royal-reaction absolute bottom-28 flex flex-col items-center gap-0.5"
                style={{ left: `${r.leftPct}%` }}
              >
                <span className="text-4xl sm:text-5xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]">
                  {r.emoji}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-royal-950/90 border border-gold-400/50 text-[10px] font-black text-gold-200 whitespace-nowrap">
                  {r.username}
                </span>
              </div>
            ))}
          </div>

          {/* Mobile Top Corner Players: RED (Top-Left) & GREEN (Top-Right) */}
          <div className="w-full max-w-[580px] grid grid-cols-2 gap-1.5 px-0.5 lg:hidden">
            <CornerPlayerPill
              player={byColor.red}
              color="red"
              isTurn={activePlayer?.color === "red" && gameState.status === "active"}
              isSpeaking={Boolean(byColor.red && commsStatus.speakingIds?.[String(byColor.red.userId)])}
              targetTokens={gameState.targetTokensToWin || 4}
              secondsLeft={secondsLeft}
              totalTurnSec={totalTurnSec}
              align="left"
            />
            <CornerPlayerPill
              player={byColor.green}
              color="green"
              isTurn={activePlayer?.color === "green" && gameState.status === "active"}
              isSpeaking={Boolean(byColor.green && commsStatus.speakingIds?.[String(byColor.green.userId)])}
              targetTokens={gameState.targetTokensToWin || 4}
              secondsLeft={secondsLeft}
              totalTurnSec={totalTurnSec}
              align="right"
            />
          </div>

          {/* Edge-to-Edge 100% Width Ludo Board */}
          <LudoBoard
            gameState={gameState}
            canSelectToken={canMove}
            onSelectToken={handleSelectToken}
            equipped={currentUser.equipped}
          />

          {/* Mobile Bottom Corner Players: BLUE (Bottom-Left) & YELLOW (Bottom-Right) */}
          <div className="w-full max-w-[580px] grid grid-cols-2 gap-1.5 px-0.5 lg:hidden">
            <CornerPlayerPill
              player={byColor.blue}
              color="blue"
              isTurn={activePlayer?.color === "blue" && gameState.status === "active"}
              isSpeaking={Boolean(byColor.blue && commsStatus.speakingIds?.[String(byColor.blue.userId)])}
              targetTokens={gameState.targetTokensToWin || 4}
              secondsLeft={secondsLeft}
              totalTurnSec={totalTurnSec}
              align="left"
            />
            <CornerPlayerPill
              player={byColor.yellow}
              color="yellow"
              isTurn={activePlayer?.color === "yellow" && gameState.status === "active"}
              isSpeaking={Boolean(byColor.yellow && commsStatus.speakingIds?.[String(byColor.yellow.userId)])}
              targetTokens={gameState.targetTokensToWin || 4}
              secondsLeft={secondsLeft}
              totalTurnSec={totalTurnSec}
              align="right"
            />
          </div>
        </div>

        {/* Bottom Thumb Dock (Mobile) / Right Control Panel (Desktop) */}
        <div className="w-full max-w-[580px] lg:max-w-none px-1 sm:px-0 pt-1.5 lg:pt-0 flex flex-col gap-3">
          {/* Primary Active Turn + Big Royal Dice Dock */}
          <div
            className="rounded-2xl px-3.5 py-2.5 sm:p-4 bg-gradient-to-br from-royal-800 to-royal-900 border-2 shadow-royal flex items-center justify-between gap-3"
            style={{ borderColor: `${activeTheme.hex}99` }}
          >
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-2">
                <AvatarBadge
                  avatar={activePlayer?.avatar || "crown"}
                  size="sm"
                  online={activePlayer?.isConnected !== false}
                />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider font-black text-gold-300">
                    {isMyTurn
                      ? gameState.mode === "local"
                        ? `${activePlayer?.username}`
                        : t("yourTurn")
                      : activePlayer?.isBot
                        ? t("computerTurn")
                        : t("opponentTurn")}
                  </p>
                  <p className="text-sm sm:text-base font-black text-white truncate flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full inline-block shrink-0"
                      style={{ backgroundColor: activeTheme.hex }}
                    />
                    {activePlayer?.username}
                    {activePlayer?.isBot && <Bot className="w-4 h-4 text-cyan-300 shrink-0" />}
                  </p>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-200 font-semibold leading-snug">
                {gameState.phase === "ROLL"
                  ? canRoll
                    ? t("tapDiceToRoll")
                    : t("waitingRoll")
                  : canMove
                    ? `${t("tapGlowingToken")} (${gameState.diceValue} ${t("steps")})`
                    : `${t("rolled")} ${gameState.diceValue} — ${t("moving")}`}
              </p>

              {isRealtimeMode && gameState.status === "active" && secondsLeft > 0 && (
                <div className="pt-1">
                  <div className="flex justify-between text-xs text-slate-300 font-bold mb-1">
                    <span>{t("timer")}</span>
                    <span className={secondsLeft <= 7 ? "text-red-400" : "text-gold-300"}>
                      {secondsLeft}s
                    </span>
                  </div>
                  <div className="h-2 bg-royal-950 rounded-full overflow-hidden">
                    <div
                      className="h-full transition-all duration-500 rounded-full"
                      style={{
                        width: `${Math.min(100, (secondsLeft / totalTurnSec) * 100)}%`,
                        backgroundColor: secondsLeft <= 6 ? "#EF4444" : activeTheme.hex,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            <RoyalDice
              value={gameState.diceValue || 6}
              rolling={rolling}
              canRoll={canRoll}
              accentColor={activePlayer?.color || "red"}
              diceSkin={currentUser.equipped?.diceSkin || null}
              onRoll={handleRoll}
              label={t("roll")}
            />
          </div>

          {/* Quick Live Flying Emoji Bar (Compact 1-Row Strip) */}
          {gameState.status === "active" && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReactionsOpen((o) => !o)}
                className="px-2.5 py-1.5 rounded-xl bg-royal-900 border border-white/10 text-xs font-bold text-gold-300 flex items-center gap-1 shrink-0 active:scale-95 transition"
              >
                <Smile className="w-3.5 h-3.5" />
                <span>{t("react")}</span>
              </button>
              <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
                {(reactionsOpen ? REACTION_EMOJIS : REACTION_EMOJIS.slice(0, 6)).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReaction(emoji)}
                    className="w-8 h-8 rounded-xl bg-royal-900 hover:bg-royal-800 border border-white/10 flex items-center justify-center text-base shrink-0 active:scale-90 transition"
                    aria-label={`Send ${emoji} reaction`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Desktop 4-Player Scoreboard Grid (Hidden on mobile because corner pills are right around board!) */}
          <div className="hidden lg:grid grid-cols-2 gap-2.5">
            {gameState.players.map((p, idx) => (
              <CornerPlayerPill
                key={p.userId}
                player={p}
                color={p.color}
                isTurn={idx === gameState.turnIndex && gameState.status === "active"}
                isSpeaking={Boolean(commsStatus.speakingIds?.[String(p.userId)])}
                targetTokens={gameState.targetTokensToWin || 4}
              />
            ))}
          </div>

          {/* Forfeit Button (Desktop inline; compact link on mobile) */}
          {gameState.status === "active" && isRealtimeMode && (
            <button
              type="button"
              onClick={handleForfeit}
              className="w-full py-2.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs sm:text-sm font-bold transition"
            >
              {t("forfeitExit")}
            </button>
          )}
        </div>
      </main>

      {/* Live Voice Chat + Live Text Chat & Quick Emojis (Online / Private Matches) */}
      {isRealtimeMode && (
        <LiveCommsPanel
          channelType="match"
          channelId={matchId}
          currentUser={currentUser}
          players={gameState.players}
          socketRef={socketRef}
          socketConnected={socketConnected}
          variant="controlled"
          open={commsOpen}
          onOpenChange={setCommsOpen}
          activeTab={commsTab}
          onTabChange={setCommsTab}
          onStatusChange={setCommsStatus}
          controlsRef={commsControlsRef}
        />
      )}

      {/* Victory Podium Modal */}
      {gameState.status === "finished" && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-gradient-to-b from-royal-800 to-royal-950 border-2 border-gold-400/70 p-6 shadow-royal text-center space-y-5">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-gold-300 to-gold-600 text-royal-950 shadow-gold mx-auto">
              <Trophy className="w-9 h-9" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-gold-300 font-bold">
                {gameState.winningTeam
                  ? `2v2 Team ${gameState.winningTeam} Victory`
                  : t("matchComplete")}
              </p>
              <h2 className="text-2xl font-black text-white mt-1">
                {gameState.winningTeam
                  ? `Team ${gameState.winningTeam} ${t("wins")}`
                  : `${gameState.rankings?.[0]?.username || "Champion"} ${t("wins")}`}
              </h2>
            </div>

            {rematchOffer && (
              <button
                type="button"
                onClick={() => router.push(`/game/${rematchOffer.newMatchId}`)}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 font-extrabold text-xs animate-pulse"
              >
                🔥 {rematchOffer.requestedBy} started a Rematch — Tap to Join!
              </button>
            )}

            <div className="space-y-2 text-left">
              {(gameState.rankings || []).map((r) => (
                <div
                  key={r.userId}
                  className={`flex items-center justify-between p-3 rounded-xl border ${
                    r.rank === 1
                      ? "bg-gold-500/15 border-gold-400/50"
                      : "bg-royal-900/70 border-white/10"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 text-center font-black text-gold-300">#{r.rank}</span>
                    <AvatarBadge avatar={r.avatar} size="xs" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {r.username} {r.team ? `(Team ${r.team})` : ""}
                      </p>
                      <p className="text-xs text-slate-300">
                        🏠 {r.tokensHome}/{gameState.targetTokensToWin || 4} Home • ⚔️ {r.captures} Captures
                      </p>
                    </div>
                  </div>
                  {r.rank === 1 && <Crown className="w-5 h-5 text-gold-400 shrink-0" />}
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-1">
              {initialMatch.tournamentId ? (
                <button
                  type="button"
                  onClick={() => router.push("/tournaments")}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2"
                >
                  <Trophy className="w-4 h-4" />
                  {t("viewBracket")}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={rematchBusy}
                  onClick={handleRematch}
                  className="w-full py-3.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 disabled:opacity-60 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
                >
                  <RotateCcw className={`w-4 h-4 ${rematchBusy ? "animate-spin" : ""}`} />
                  {rematchBusy ? t("creatingRematch") : t("rematchBtn")}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => router.push("/")}
                  className="py-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 font-bold text-xs sm:text-sm"
                >
                  {t("homeScreen")}
                </button>
                <button
                  type="button"
                  onClick={() => router.push(isRealtimeMode ? "/lobby" : "/leaderboard")}
                  className="py-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 font-bold text-xs sm:text-sm text-gold-300"
                >
                  {isRealtimeMode ? t("multiplayerLobby") : t("leaderboard")}
                </button>
              </div>

              <WinnerShareCard
                winnerName={
                  gameState.winningTeam
                    ? `Team ${gameState.winningTeam}`
                    : gameState.rankings?.[0]?.username || "Champion"
                }
                mode={
                  gameState.variant === "rush"
                    ? "Rush Ludo"
                    : gameState.variant === "team2v2"
                      ? "2v2 Team Up"
                      : "Classic Royal"
                }
                captures={gameState.rankings?.[0]?.captures || 0}
                tokensHome={gameState.rankings?.[0]?.tokensHome || gameState.targetTokensToWin || 4}
                referralCode={currentUser.playerId || ""}
              />
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-sm rounded-2xl bg-royal-900 border border-white/15 p-5 space-y-4 shadow-royal"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-400" />
                Report Player or Bug
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-bold block">Player (optional)</label>
              <select
                value={reportTarget}
                onChange={(e) => setReportTarget(e.target.value)}
                className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-3 text-sm text-white"
              >
                <option value="">General Match Issue</option>
                {gameState.players
                  .filter((p) => !p.isBot && p.userId !== currentUser.id)
                  .map((p) => (
                    <option key={p.userId} value={p.username}>
                      {p.username} ({p.playerId})
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300 font-bold block">Reason</label>
              <textarea
                required
                minLength={5}
                maxLength={300}
                rows={3}
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            {reportStatus && <p className="text-xs text-gold-300 font-bold">{reportStatus}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-royal-800 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-gold-500 text-royal-950 text-sm font-black"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
