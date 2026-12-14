"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Crown, RotateCcw, Trophy, Users, Volume2, VolumeX, WifiOff } from "lucide-react";
import LudoBoard from "@/components/board/LudoBoard";
import RoyalDice from "@/components/dice/RoyalDice";
import ConfettiOverlay from "@/components/common/ConfettiOverlay";
import { useLang } from "@/components/common/LanguageProvider";
import {
  applyTokenMove,
  createInitialGameState,
  rollDiceForState,
} from "@/lib/game-engine";
import { chooseAIMove } from "@/lib/ai-player";
import { COLOR_THEMES, getSeatColors } from "@/lib/game-rules";
import { soundManager } from "@/lib/sound";

export default function OfflineGameClient() {
  const { t } = useLang();
  const [mode, setMode] = useState("ai"); // ai | local
  const [variant, setVariant] = useState("classic"); // classic | rush | team2v2
  const [difficulty, setDifficulty] = useState("medium");
  const [playerCount, setPlayerCount] = useState(2);
  const [names, setNames] = useState(["You", "Player 2", "Player 3", "Player 4"]);
  const [gameState, setGameState] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [smartAuto, setSmartAuto] = useState(true);
  const [confettiKey, setConfettiKey] = useState(0);
  const botRef = useRef(false);

  useEffect(() => {
    setSoundOn(soundManager.getPrefs().soundEnabled);
  }, []);

  function startMatch() {
    soundManager.play("click");
    const count = variant === "team2v2" ? 4 : Math.max(2, Math.min(4, Number(playerCount) || 2));
    const colors = getSeatColors(count);
    const botNames = ["Baron Byte", "Countess Nova", "Duke Apex"];
    const players = [];

    if (mode === "ai") {
      players.push({
        userId: "offline_human",
        playerId: "OFFLINE-1",
        username: (names[0] || "You").trim().slice(0, 16) || "You",
        avatar: "crown",
        color: colors[0],
        isBot: false,
      });
      for (let i = 1; i < count; i++) {
        players.push({
          userId: `offline_bot_${i}`,
          playerId: `BOT-${i}`,
          username: `${botNames[i - 1] || `Bot ${i}`} (${difficulty.toUpperCase()})`,
          avatar: "knight",
          color: colors[i],
          isBot: true,
          aiDifficulty: difficulty,
        });
      }
    } else {
      for (let i = 0; i < count; i++) {
        players.push({
          userId: `offline_p_${i}`,
          playerId: `LOCAL-${i + 1}`,
          username: (names[i] || `Player ${i + 1}`).trim().slice(0, 16) || `Player ${i + 1}`,
          avatar: "crown",
          color: colors[i],
          isBot: false,
        });
      }
    }

    const initial = createInitialGameState(players, {
      matchId: `offline_${Date.now()}`,
      mode,
      variant,
      turnTimeoutMs: 0,
    });
    setGameState(initial);
  }

  const activePlayer = gameState?.players?.[gameState.turnIndex] || null;
  const isHumanTurn = Boolean(gameState && gameState.status === "active" && activePlayer && !activePlayer.isBot);
  const canRoll = isHumanTurn && gameState.phase === "ROLL" && !rolling;
  const canMove = isHumanTurn && gameState.phase === "MOVE";

  const handleRoll = useCallback(() => {
    if (!canRoll || !gameState || !activePlayer) return;
    setRolling(true);
    soundManager.play("dice");
    setTimeout(() => {
      setGameState((prev) => {
        if (!prev) return prev;
        const ap = prev.players[prev.turnIndex];
        const res = rollDiceForState(prev, ap.userId, { bypassActorCheck: true });
        return res.ok ? res.state : prev;
      });
      setRolling(false);
    }, 580);
  }, [canRoll, gameState, activePlayer]);

  const handleSelectToken = useCallback(
    (tokenIndex) => {
      if (!canMove) return;
      setGameState((prev) => {
        if (!prev) return prev;
        const ap = prev.players[prev.turnIndex];
        const res = applyTokenMove(prev, ap.userId, tokenIndex, { bypassActorCheck: true });
        if (res.ok) {
          if (res.gameFinished || res.reachedHome) setConfettiKey(Date.now());
          return res.state;
        }
        return prev;
      });
    },
    [canMove]
  );

  // Smart auto-move single legal move (natural Ludo King pause so dice lands visibly first)
  useEffect(() => {
    if (!canMove || !smartAuto) return;
    if (gameState?.validMoves?.length === 1) {
      const only = gameState.validMoves[0];
      const t = setTimeout(() => handleSelectToken(only), 680);
      return () => clearTimeout(t);
    }
  }, [canMove, smartAuto, gameState?.validMoves, gameState?.moveSeq, handleSelectToken]);

  // Pure Client-Side AI Driver (Natural Human-Like Pacing, Zero Network!)
  useEffect(() => {
    if (!gameState || gameState.status !== "active") return;
    const ap = gameState.players[gameState.turnIndex];
    if (!ap || !ap.isBot || botRef.current) return;

    botRef.current = true;
    const isRollPhase = gameState.phase === "ROLL";
    const delay = isRollPhase ? 850 : 750;
    const t = setTimeout(() => {
      if (isRollPhase) {
        setRolling(true);
        soundManager.play("dice");
        setTimeout(() => {
          setGameState((prev) => {
            if (!prev || prev.status !== "active") return prev;
            const cur = prev.players[prev.turnIndex];
            if (!cur || !cur.isBot || prev.phase !== "ROLL") return prev;
            const r = rollDiceForState(prev, cur.userId);
            return r.ok ? r.state : prev;
          });
          setRolling(false);
          botRef.current = false;
        }, 520);
        return;
      }
      setGameState((prev) => {
        if (!prev || prev.status !== "active") return prev;
        const cur = prev.players[prev.turnIndex];
        if (!cur || !cur.isBot || prev.phase !== "MOVE") return prev;
        const pick = chooseAIMove(prev, cur.aiDifficulty || "medium");
        if (pick === null || pick === undefined) return prev;
        const m = applyTokenMove(prev, cur.userId, pick);
        if (m.ok) {
          if (m.gameFinished || m.reachedHome) setConfettiKey(Date.now());
          return m.state;
        }
        return prev;
      });
      botRef.current = false;
    }, delay);

    return () => {
      clearTimeout(t);
      botRef.current = false;
    };
  }, [gameState]);

  const activeTheme = useMemo(
    () => COLOR_THEMES[activePlayer?.color || "red"],
    [activePlayer?.color]
  );

  if (!gameState) {
    return (
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              <WifiOff className="w-3.5 h-3.5" /> Zero Internet Required
            </span>
            <h1 className="text-2xl font-black text-white mt-2">{t("offlineTitle")}</h1>
            <p className="text-xs text-slate-300">{t("offlineDesc")}</p>
          </div>
          <Link
            href="/"
            className="px-3 py-2 rounded-xl bg-royal-800 border border-white/10 text-xs font-bold text-slate-200"
          >
            ← {t("home")}
          </Link>
        </div>

        <div className="rounded-3xl bg-royal-900/90 border border-white/10 p-5 space-y-4 shadow-royal">
          {/* Mode */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("ai")}
              className={`py-3 rounded-2xl border font-black text-xs flex items-center justify-center gap-2 ${
                mode === "ai"
                  ? "bg-gold-500/20 border-gold-400 text-gold-300"
                  : "bg-royal-950 border-white/10 text-slate-300"
              }`}
            >
              <Bot className="w-4 h-4" /> VS Computer
            </button>
            <button
              type="button"
              onClick={() => setMode("local")}
              className={`py-3 rounded-2xl border font-black text-xs flex items-center justify-center gap-2 ${
                mode === "local"
                  ? "bg-gold-500/20 border-gold-400 text-gold-300"
                  : "bg-royal-950 border-white/10 text-slate-300"
              }`}
            >
              <Users className="w-4 h-4" /> Pass & Play
            </button>
          </div>

          {/* Variant */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">Game Variant</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { k: "classic", l: `👑 ${t("classicMode")}` },
                { k: "rush", l: t("rushMode") },
                { k: "magic", l: t("magicMode") },
                { k: "team2v2", l: t("team2v2Mode") },
              ].map((v) => (
                <button
                  key={v.k}
                  type="button"
                  onClick={() => {
                    setVariant(v.k);
                    if (v.k === "team2v2") setPlayerCount(4);
                  }}
                  className={`py-2.5 rounded-xl border text-xs font-extrabold ${
                    variant === v.k
                      ? "bg-gold-500/20 border-gold-400 text-gold-300"
                      : "bg-royal-950 border-white/10 text-slate-300"
                  }`}
                >
                  {v.l}
                </button>
              ))}
            </div>
          </div>

          {/* Players & Difficulty */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-300">Players</label>
              <select
                value={variant === "team2v2" ? 4 : playerCount}
                disabled={variant === "team2v2"}
                onChange={(e) => setPlayerCount(Number(e.target.value))}
                className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
              >
                <option value={2}>2 Players</option>
                <option value={3}>3 Players</option>
                <option value={4}>4 Players</option>
              </select>
            </div>
            {mode === "ai" && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-300">AI Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                  className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </div>
            )}
          </div>

          {/* Player Names for Pass & Play */}
          {mode === "local" && (
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: variant === "team2v2" ? 4 : playerCount }).map((_, idx) => (
                <input
                  key={idx}
                  value={names[idx] || ""}
                  onChange={(e) => {
                    const next = [...names];
                    next[idx] = e.target.value;
                    setNames(next);
                  }}
                  placeholder={`Player ${idx + 1}`}
                  className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
                />
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={startMatch}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold active:scale-95 transition"
          >
            {t("startOfflineMatch")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-royal-950 text-white flex flex-col justify-between">
      <ConfettiOverlay triggerKey={confettiKey} intensity={gameState.status === "finished" ? "big" : "mini"} />

      <header className="px-2.5 py-2 bg-royal-900/95 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setGameState(null)}
            className="w-9 h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-black text-gold-300 truncate">
              OFFLINE • {mode === "ai" ? `VS AI (${difficulty.toUpperCase()})` : "PASS & PLAY"}
            </p>
            <p className="text-[11px] text-slate-300 truncate">{gameState.lastEvent?.message}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSmartAuto((v) => !v)}
            className={`px-2 h-8 rounded-xl border text-[10px] font-black ${
              smartAuto ? "bg-gold-500/20 border-gold-400/50 text-gold-300" : "bg-royal-800 border-white/10 text-slate-400"
            }`}
          >
            ⚡Auto
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !soundOn;
              setSoundOn(next);
              soundManager.updatePrefs({ soundEnabled: next });
            }}
            className="w-8 h-8 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-1.5 py-2 flex flex-col items-center justify-between gap-2">
        <LudoBoard gameState={gameState} canSelectToken={canMove} onSelectToken={handleSelectToken} />

        <div
          className="w-full rounded-2xl px-3.5 py-2.5 bg-royal-900 border-2 flex items-center justify-between gap-3"
          style={{ borderColor: `${activeTheme.hex}99` }}
        >
          <div className="min-w-0">
            <p className="text-xs uppercase font-black text-gold-300">
              {activePlayer?.isBot ? t("computerTurn") : `${activePlayer?.username}`}
            </p>
            <p className="text-xs text-slate-300 mt-0.5">
              {gameState.phase === "ROLL"
                ? canRoll
                  ? t("tapDiceToRoll")
                  : t("waitingRoll")
                : `${t("tapGlowingToken")} (${gameState.diceValue} ${t("steps")})`}
            </p>
          </div>
          <RoyalDice
            value={gameState.diceValue || 6}
            rolling={rolling}
            canRoll={canRoll}
            accentColor={activePlayer?.color || "red"}
            onRoll={handleRoll}
            label={t("roll")}
          />
        </div>
      </main>

      {gameState.status === "finished" && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-royal-900 border-2 border-gold-400/70 p-6 text-center space-y-4 shadow-royal">
            <div className="w-14 h-14 rounded-full bg-gold-500 text-royal-950 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-black text-white">
              {gameState.winningTeam
                ? `Team ${gameState.winningTeam} Wins!`
                : `${gameState.rankings?.[0]?.username || "Winner"} Wins!`}
            </h2>
            <div className="space-y-1.5 text-left">
              {(gameState.rankings || []).map((r) => (
                <div key={r.userId} className="flex items-center justify-between px-3 py-2 rounded-xl bg-royal-950/70 border border-white/10 text-xs">
                  <span className="font-bold text-white">#{r.rank} {r.username}</span>
                  <span className="text-gold-300 font-black">
                    {r.rank === 1 && <Crown className="w-3.5 h-3.5 inline mr-1" />}
                    🏠 {r.tokensHome} • ⚔️ {r.captures}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={startMatch}
                className="py-3 rounded-xl bg-gold-500 text-royal-950 font-black text-xs flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <button
                type="button"
                onClick={() => setGameState(null)}
                className="py-3 rounded-xl bg-royal-800 text-white font-bold text-xs"
              >
                Change Setup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
