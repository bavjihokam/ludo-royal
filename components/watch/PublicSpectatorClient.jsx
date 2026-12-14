"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Eye, Radio } from "lucide-react";
import LudoBoard from "@/components/board/LudoBoard";
import {
  fetchPublicSpectateMatchAction,
  sendSpectatorCheerAction,
} from "@/actions/spectate";

const CHEERS = ["🔥", "👏", "👑", "🎉", "😱", "🎲"];

export default function PublicSpectatorClient({ matchId, initialState }) {
  const [gameState, setGameState] = useState(initialState);
  const [cheers, setCheers] = useState([]);
  const seenRef = useRef(new Set());

  useEffect(() => {
    let busy = false;
    const poll = async () => {
      if (busy || (typeof document !== "undefined" && document.hidden)) return;
      busy = true;
      try {
        const res = await fetchPublicSpectateMatchAction(matchId);
        if (res?.ok && res.state) {
          setGameState(res.state);
          const cutoff = Date.now() - 8000;
          for (const r of res.recentReactions || []) {
            if (r.timestamp >= cutoff && !seenRef.current.has(r.id)) {
              seenRef.current.add(r.id);
              const leftPct = 18 + Math.floor(Math.random() * 64);
              setCheers((prev) => [...prev.slice(-8), { ...r, leftPct }]);
              setTimeout(() => setCheers((prev) => prev.filter((x) => x.id !== r.id)), 2400);
            }
          }
        }
      } finally {
        busy = false;
      }
    };
    const id = setInterval(poll, 1200);
    return () => clearInterval(id);
  }, [matchId]);

  async function handleCheer(emoji) {
    const res = await sendSpectatorCheerAction(matchId, emoji);
    if (res?.ok && res.reaction) {
      seenRef.current.add(res.reaction.id);
      const leftPct = 20 + Math.floor(Math.random() * 60);
      setCheers((prev) => [...prev.slice(-8), { ...res.reaction, leftPct }]);
      setTimeout(() => setCheers((prev) => prev.filter((x) => x.id !== res.reaction.id)), 2400);
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-4 pb-24 space-y-4">
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {cheers.map((c) => (
          <div
            key={c.id}
            className="animate-royal-reaction absolute bottom-28 flex flex-col items-center"
            style={{ left: `${c.leftPct}%` }}
          >
            <span className="text-4xl drop-shadow">{c.emoji}</span>
            <span className="px-2 py-0.5 rounded-full bg-royal-950/90 text-[10px] font-black text-gold-200">
              {c.username}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600/25 border border-red-400/50 text-red-200 text-xs font-black">
            <Radio className="w-3.5 h-3.5 animate-pulse" /> LIVE SPECTATE
          </span>
          <span className="text-xs text-slate-300 font-bold flex items-center gap-1">
            <Eye className="w-3.5 h-3.5 text-gold-300" /> Read-Only Viewer
          </span>
        </div>
        <Link href="/watch" className="px-3 py-1.5 rounded-xl bg-royal-800 text-xs font-bold">
          ← All Live Matches
        </Link>
      </div>

      <div className="grid lg:grid-cols-[1fr_280px] gap-4 items-start">
        <div className="space-y-3">
          <LudoBoard gameState={gameState} canSelectToken={false} />
          <div className="rounded-2xl bg-royal-900 border border-white/10 p-3 flex items-center justify-between gap-2">
            <span className="text-xs font-black text-gold-300 shrink-0">Cheer Live:</span>
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {CHEERS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleCheer(em)}
                  className="w-9 h-9 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-lg active:scale-90 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-royal-900/90 border border-white/10 p-4 space-y-3">
          <p className="text-xs uppercase font-black text-gold-300">Live Scoreboard</p>
          <p className="text-xs text-slate-200 bg-royal-950/70 rounded-xl p-2.5 border border-white/5">
            {gameState.lastEvent?.message || "Match in progress..."}
          </p>
          <div className="space-y-2">
            {(gameState.players || []).map((p, idx) => (
              <div
                key={p.userId}
                className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                  idx === gameState.turnIndex && gameState.status === "active"
                    ? "bg-royal-800 border-gold-400"
                    : "bg-royal-950/70 border-white/5"
                }`}
              >
                <span className="font-bold text-white truncate">{p.username}</span>
                <span className="text-gold-300 font-black">
                  🏠 {p.finishedCount}/{gameState.targetTokensToWin || 4} • ⚔️ {p.captures}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
