"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import LudoBoard from "@/components/board/LudoBoard";
import RoyalDice from "@/components/dice/RoyalDice";

export default function MatchReplayClient({ matchId, frames = [], fallbackState }) {
  const usableFrames =
    frames.length > 0
      ? frames
      : [{ seq: 0, type: "SNAPSHOT", message: "Current match state", snapshot: fallbackState }];

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    if (index >= usableFrames.length - 1) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setIndex((i) => Math.min(usableFrames.length - 1, i + 1)), 900);
    return () => clearTimeout(t);
  }, [playing, index, usableFrames.length]);

  const current = usableFrames[index] || usableFrames[0];
  const state = current.snapshot || fallbackState;
  const active = state?.players?.[state.turnIndex];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-[520px_1fr] gap-5 items-start">
        <LudoBoard gameState={state} canSelectToken={false} />

        <div className="space-y-4">
          <div className="rounded-3xl bg-royal-900 border border-gold-400/35 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-gold-300 font-bold">
                  Frame {index + 1} / {usableFrames.length}
                </p>
                <h2 className="text-base font-black text-white font-mono">{matchId}</h2>
              </div>
              <RoyalDice
                value={state?.diceValue || 6}
                canRoll={false}
                accentColor={active?.color || "red"}
                label="REPLAY"
              />
            </div>

            <p className="text-xs text-slate-200 bg-royal-950 rounded-xl p-3 border border-white/10">
              <strong className="text-gold-300">[{current.type}]</strong>{" "}
              {current.message || state?.lastEvent?.message || "State snapshot"}
            </p>

            {/* Scrubber */}
            <input
              type="range"
              min={0}
              max={Math.max(0, usableFrames.length - 1)}
              value={index}
              onChange={(e) => {
                setPlaying(false);
                setIndex(Number(e.target.value));
              }}
              className="w-full accent-gold-400"
            />

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setIndex(0);
                }}
                className="p-2.5 rounded-xl bg-royal-800 border border-white/10"
                title="Restart"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setIndex((i) => Math.max(0, i - 1));
                }}
                className="p-2.5 rounded-xl bg-royal-800 border border-white/10"
                title="Previous Step"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="px-5 py-2.5 rounded-xl bg-gold-400 text-royal-950 font-black text-xs flex items-center gap-1.5"
              >
                {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {playing ? "Pause" : "Play Replay"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setIndex((i) => Math.min(usableFrames.length - 1, i + 1));
                }}
                className="p-2.5 rounded-xl bg-royal-800 border border-white/10"
                title="Next Step"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="rounded-3xl bg-royal-900 border border-white/10 p-4 max-h-72 overflow-y-auto space-y-1.5">
            {usableFrames.map((f, i) => (
              <button
                key={`${f.seq}-${i}`}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setIndex(i);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs transition ${
                  i === index
                    ? "bg-gold-500/20 border border-gold-400/40 text-gold-200 font-bold"
                    : "bg-royal-950/60 text-slate-300 hover:bg-royal-800"
                }`}
              >
                <span className="font-mono text-slate-500 mr-2">#{i + 1}</span>
                <span className="font-mono text-gold-400 mr-1.5">[{f.type}]</span>
                {f.message || "Move"}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
