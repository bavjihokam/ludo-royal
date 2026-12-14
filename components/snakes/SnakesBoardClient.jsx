"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Crown, RotateCcw, Trophy, Users, Volume2, VolumeX } from "lucide-react";
import RoyalDice from "@/components/dice/RoyalDice";
import ConfettiOverlay from "@/components/common/ConfettiOverlay";
import { useLang } from "@/components/common/LanguageProvider";
import {
  LADDERS,
  SNAKES,
  SNAKE_COLORS,
  cellToCoords,
  createSnakesState,
  stepSnakesTurn,
} from "@/lib/snakes-engine";
import { soundManager } from "@/lib/sound";
import { recordSnakesWinAction } from "@/actions/snakes";

function LadderGraphic({ from, to }) {
  const [x1, y1] = cellToCoords(from);
  const [x2, y2] = cellToCoords(to);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * 0.14;
  const ny = (dx / len) * 0.14;
  const rungs = Math.max(3, Math.floor(len * 2.2));

  return (
    <g opacity="0.92">
      <line x1={x1 + nx} y1={y1 + ny} x2={x2 + nx} y2={y2 + ny} stroke="#F59E0B" strokeWidth="0.1" strokeLinecap="round" />
      <line x1={x1 - nx} y1={y1 - ny} x2={x2 - nx} y2={y2 - ny} stroke="#FDE047" strokeWidth="0.1" strokeLinecap="round" />
      {Array.from({ length: rungs }).map((_, i) => {
        const t = (i + 1) / (rungs + 1);
        const rx = x1 + dx * t;
        const ry = y1 + dy * t;
        return (
          <line
            key={i}
            x1={rx + nx}
            y1={ry + ny}
            x2={rx - nx}
            y2={ry - ny}
            stroke="#FEF08A"
            strokeWidth="0.075"
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

function SnakeGraphic({ from, to, color }) {
  const [x1, y1] = cellToCoords(from);
  const [x2, y2] = cellToCoords(to);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const c1x = x1 + dx * 0.33 - dy * 0.22;
  const c1y = y1 + dy * 0.33 + dx * 0.22;
  const c2x = x1 + dx * 0.66 + dy * 0.22;
  const c2y = y1 + dy * 0.66 - dx * 0.22;
  const d = `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;

  return (
    <g opacity="0.9">
      <path d={d} fill="none" stroke="rgba(0,0,0,0.45)" strokeWidth="0.26" strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth="0.19" strokeLinecap="round" />
      <path d={d} fill="none" stroke="#FFFFFF" strokeWidth="0.06" strokeDasharray="0.14 0.24" strokeLinecap="round" opacity="0.7" />
      {/* Snake Head */}
      <circle cx={x1} cy={y1} r="0.22" fill={color} stroke="#FFFFFF" strokeWidth="0.04" />
      <circle cx={x1 - 0.07} cy={y1 - 0.05} r="0.045" fill="#FEF08A" />
      <circle cx={x1 + 0.07} cy={y1 - 0.05} r="0.045" fill="#FEF08A" />
      <circle cx={mx} cy={my} r="0.03" fill="transparent" />
    </g>
  );
}

export default function SnakesBoardClient({ username = "You" }) {
  const { t } = useLang();
  const [mode, setMode] = useState("ai");
  const [playerCount, setPlayerCount] = useState(2);
  const [state, setState] = useState(null);
  const [rolling, setRolling] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [confettiKey, setConfettiKey] = useState(0);
  const [winCoins, setWinCoins] = useState(0);
  const botBusy = useRef(false);

  useEffect(() => {
    setSoundOn(soundManager.getPrefs().soundEnabled);
  }, []);

  function startMatch() {
    soundManager.play("click");
    setWinCoins(0);
    const list = [];
    if (mode === "ai") {
      list.push({ id: "human", username, isBot: false });
      const bots = ["King Cobra AI", "Royal Viper AI", "Golden Python AI"];
      for (let i = 1; i < playerCount; i++) {
        list.push({ id: `bot_${i}`, username: bots[i - 1], isBot: true });
      }
    } else {
      for (let i = 0; i < playerCount; i++) {
        list.push({ id: `p_${i}`, username: i === 0 ? username : `Player ${i + 1}`, isBot: false });
      }
    }
    setState(createSnakesState(list));
  }

  const activePlayer = state?.players?.[state.turnIndex] || null;
  const canRoll = Boolean(state && state.status === "active" && activePlayer && !activePlayer.isBot && !rolling);

  const performRoll = useCallback(() => {
    if (!state || state.status !== "active" || rolling) return;
    setRolling(true);
    soundManager.play("dice");
    setTimeout(() => {
      setState((prev) => {
        if (!prev || prev.status !== "active") return prev;
        const next = stepSnakesTurn(prev);
        if (next.status === "finished") {
          soundManager.play("win");
          setConfettiKey(Date.now());
          if (mode === "ai" && next.winner?.id === "human") {
            recordSnakesWinAction({ mode: "ai" }).then((r) => {
              if (r?.ok && r.coins > 0) setWinCoins(r.coins);
            });
          }
        } else if (next.lastJump?.type === "ladder") {
          soundManager.play("safe");
        } else if (next.lastJump?.type === "snake") {
          soundManager.play("capture");
        } else {
          soundManager.play("move");
        }
        return next;
      });
      setRolling(false);
    }, 580);
  }, [state, rolling, mode]);

  // Bot turn driver (natural human-like pace)
  useEffect(() => {
    if (!state || state.status !== "active" || rolling || botBusy.current) return;
    const ap = state.players[state.turnIndex];
    if (!ap?.isBot) return;
    botBusy.current = true;
    const t = setTimeout(() => {
      botBusy.current = false;
      performRoll();
    }, 950);
    return () => {
      clearTimeout(t);
      botBusy.current = false;
    };
  }, [state, rolling, performRoll]);

  const cells = useMemo(() => {
    const arr = [];
    for (let n = 1; n <= 100; n++) {
      const [cx, cy] = cellToCoords(n);
      arr.push({ n, x: cx - 0.5, y: cy - 0.5, cx, cy });
    }
    return arr;
  }, []);

  if (!state) {
    return (
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300">
              🐍 Classic Board #2
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">{t("snakesTitle")}</h1>
            <p className="text-xs text-slate-300">{t("snakesDesc")}</p>
          </div>
          <Link href="/" className="px-3 py-2 rounded-xl bg-royal-800 border border-white/10 text-xs font-bold">
            ← {t("home")}
          </Link>
        </div>

        <div className="rounded-3xl bg-royal-900/95 border border-gold-400/35 p-5 space-y-4 shadow-royal">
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
              <Bot className="w-4 h-4" /> VS Computer (+75 🪙)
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

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300">Number of Players</label>
            <div className="grid grid-cols-3 gap-2">
              {[2, 3, 4].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPlayerCount(c)}
                  className={`py-2.5 rounded-xl border text-xs font-black ${
                    playerCount === c
                      ? "bg-gold-500/20 border-gold-400 text-gold-300"
                      : "bg-royal-950 border-white/10 text-slate-300"
                  }`}
                >
                  {c} Players
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={startMatch}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-royal-950 font-black text-sm shadow-gold active:scale-95 transition"
          >
            {t("startSnakes")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden bg-royal-950 text-white flex flex-col justify-between">
      <ConfettiOverlay triggerKey={confettiKey} intensity="big" />

      <header className="px-3 py-2 bg-royal-900/95 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setState(null)}
            className="w-9 h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-black text-emerald-300">🐍 SNAKES & LADDERS</p>
            <p className="text-[11px] text-slate-200 truncate">{state.lastMessage}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            const next = !soundOn;
            setSoundOn(next);
            soundManager.updatePrefs({ soundEnabled: next });
          }}
          className="w-9 h-9 rounded-xl bg-royal-800 border border-white/10 flex items-center justify-center shrink-0"
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
        </button>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-1.5 py-2 flex flex-col items-center justify-between gap-2">
        {/* Player Progress Pills */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {state.players.map((p, idx) => (
            <div
              key={p.id}
              className={`rounded-xl px-2.5 py-1.5 border text-xs flex items-center justify-between gap-1 ${
                idx === state.turnIndex && state.status === "active"
                  ? "bg-royal-800 border-gold-400 shadow-gold"
                  : "bg-royal-900/80 border-white/10"
              }`}
            >
              <span className="font-extrabold truncate flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                {p.username}
              </span>
              <span className="font-mono font-black text-gold-300 shrink-0">{p.pos}/100</span>
            </div>
          ))}
        </div>

        {/* 10x10 SVG Board */}
        <div className="ludo-board-shell relative mx-auto rounded-2xl p-1 sm:p-2 bg-gradient-to-br from-emerald-500/50 via-royal-800 to-gold-500/50 shadow-royal">
          <svg viewBox="0 0 10 10" className="w-full h-full rounded-xl block bg-[#0B122B]">
            {cells.map((c) => {
              const isEven = (Math.floor(c.x) + Math.floor(c.y)) % 2 === 0;
              const isFinish = c.n === 100;
              const fill = isFinish ? "#F59E0B" : isEven ? "#131D42" : "#1B2959";
              return (
                <g key={c.n}>
                  <rect x={c.x} y={c.y} width={1} height={1} fill={fill} stroke="#334155" strokeWidth="0.03" />
                  <text
                    x={c.x + 0.14}
                    y={c.y + 0.3}
                    fontSize="0.24"
                    fontWeight="800"
                    fill={isFinish ? "#070B1A" : "rgba(255,255,255,0.68)"}
                  >
                    {c.n === 100 ? "👑100" : c.n}
                  </text>
                </g>
              );
            })}

            {/* Golden Ladders */}
            {Object.entries(LADDERS).map(([from, to]) => (
              <LadderGraphic key={`lad-${from}`} from={Number(from)} to={Number(to)} />
            ))}

            {/* Royal Snakes */}
            {Object.entries(SNAKES).map(([from, to], idx) => (
              <SnakeGraphic
                key={`snk-${from}`}
                from={Number(from)}
                to={Number(to)}
                color={SNAKE_COLORS[idx % SNAKE_COLORS.length]}
              />
            ))}

            {/* Player Pawns */}
            {state.players.map((p, idx) => {
              const [cx, cy] = p.pos > 0 ? cellToCoords(p.pos) : [0.35 + idx * 0.2, 9.75];
              const offset = [
                [-0.14, -0.1],
                [0.14, -0.1],
                [-0.14, 0.14],
                [0.14, 0.14],
              ][idx % 4];
              const tx = p.pos > 0 ? cx + offset[0] : cx;
              const ty = p.pos > 0 ? cy + offset[1] : cy;
              return (
                <g
                  key={p.id}
                  transform={`translate(${tx}, ${ty})`}
                  style={{ transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                >
                  <circle cx={0} cy={0} r={0.25} fill={p.color} stroke="#FFFFFF" strokeWidth="0.06" />
                  <circle cx={0} cy={0} r={0.09} fill="#FEF08A" />
                </g>
              );
            })}
          </svg>
        </div>

        {/* Bottom Turn & Dice Dock */}
        <div className="w-full rounded-2xl px-3.5 py-2.5 bg-royal-900 border-2 border-emerald-400/50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase font-black text-emerald-300">
              {activePlayer?.isBot ? t("computerRolling") : activePlayer?.username}
            </p>
            <p className="text-xs text-slate-300 mt-0.5 truncate">{state.lastMessage}</p>
          </div>
          <RoyalDice
            value={state.diceValue || 6}
            rolling={rolling}
            canRoll={canRoll}
            accentColor={state.turnIndex === 0 ? "red" : state.turnIndex === 1 ? "green" : "yellow"}
            onRoll={performRoll}
            label={t("roll")}
          />
        </div>
      </main>

      {state.status === "finished" && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-royal-900 border-2 border-gold-400/70 p-6 text-center space-y-4 shadow-royal">
            <div className="w-14 h-14 rounded-full bg-gold-500 text-royal-950 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8" />
            </div>
            <div>
              <p className="text-xs font-black uppercase text-emerald-300">Snakes & Ladders Champion</p>
              <h2 className="text-2xl font-black text-white mt-1 flex items-center justify-center gap-1.5">
                <Crown className="w-6 h-6 text-gold-400" />
                {state.winner?.username} Wins!
              </h2>
              {winCoins > 0 && (
                <p className="text-xs font-black text-gold-300 mt-1">🪙 +{winCoins} Royal Coins credited!</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={startMatch}
                className="py-3 rounded-xl bg-gold-500 text-royal-950 font-black text-xs flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-4 h-4" /> Play Again
              </button>
              <Link
                href="/"
                className="py-3 rounded-xl bg-royal-800 text-white font-bold text-xs flex items-center justify-center"
              >
                Home Screen
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
