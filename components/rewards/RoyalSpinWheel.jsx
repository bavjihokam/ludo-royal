"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, Sparkles, RotateCw } from "lucide-react";
import { spinRoyalWheelAction } from "@/actions/features";
import { soundManager } from "@/lib/sound";

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export default function RoyalSpinWheel({ initialStatus }) {
  const router = useRouter();
  const segments = initialStatus?.segments || [];
  const sliceDeg = segments.length > 0 ? 360 / segments.length : 45;

  const [canSpin, setCanSpin] = useState(Boolean(initialStatus?.canSpinToday));
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(initialStatus?.todayReward || null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(initialStatus?.history || []);

  async function handleSpin() {
    if (!canSpin || spinning) return;
    setError("");
    setSpinning(true);
    soundManager.play("dice");

    const res = await spinRoyalWheelAction();
    if (!res?.ok || !res.segment) {
      setSpinning(false);
      setError(res?.error || "Could not spin right now.");
      return;
    }

    const seg = res.segment;
    // Land exact segment center under the top pointer (0 deg)
    const segCenter = seg.id * sliceDeg + sliceDeg / 2;
    const targetMod = (360 - (segCenter % 360)) % 360;
    const fullSpins = 360 * 6;
    setRotation((prev) => {
      const base = prev - (prev % 360);
      return base + fullSpins + targetMod;
    });

    setTimeout(() => {
      setSpinning(false);
      setCanSpin(false);
      setResult(seg);
      setHistory((prev) => [
        {
          id: `now_${Date.now()}`,
          dateKey: initialStatus?.dateKey || "Today",
          label: seg.label,
          coins: seg.coins,
          xp: seg.xp,
        },
        ...prev.slice(0, 7),
      ]);
      soundManager.play("win");
      router.refresh();
    }, 4300);
  }

  return (
    <section className="rounded-3xl bg-gradient-to-br from-royal-800/95 via-royal-900 to-royal-950 border-2 border-gold-400/45 p-5 sm:p-6 shadow-royal space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest font-black text-gold-300">
            <Sparkles className="w-3.5 h-3.5" />
            Daily Free Lucky Wheel
          </span>
          <h2 className="text-xl font-black text-white mt-0.5">Royal Spin Wheel</h2>
          <p className="text-xs text-slate-300">
            1 free spin every day — win up to 1,000 Demo Coins + Bonus XP!
          </p>
        </div>
        <span
          className={`px-3 py-1.5 rounded-full text-xs font-extrabold border ${
            canSpin
              ? "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
              : "bg-royal-800 border-white/10 text-slate-300"
          }`}
        >
          {canSpin ? "1 Free Spin Ready!" : "Spun Today ✓"}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6 items-center">
        {/* SVG Wheel */}
        <div className="relative mx-auto w-[250px] h-[250px] sm:w-[270px] sm:h-[270px] flex items-center justify-center">
          {/* Top Pointer Needle */}
          <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[22px] border-t-gold-400 drop-shadow-[0_3px_6px_rgba(0,0,0,0.8)]" />

          <div
            className="w-full h-full rounded-full p-1.5 bg-gradient-to-br from-gold-300 via-amber-500 to-gold-700 shadow-gold"
            style={{
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? "transform 4.2s cubic-bezier(0.12, 0.85, 0.16, 1)" : "none",
            }}
          >
            <svg viewBox="0 0 240 240" className="w-full h-full rounded-full">
              {segments.map((seg, i) => {
                const start = i * sliceDeg;
                const end = start + sliceDeg;
                const mid = start + sliceDeg / 2;
                const textPos = polarToCartesian(120, 120, 78, mid);
                return (
                  <g key={seg.id}>
                    <path
                      d={slicePath(120, 120, 118, start, end)}
                      fill={seg.color}
                      stroke="#F5C451"
                      strokeWidth="1.5"
                    />
                    <text
                      x={textPos.x}
                      y={textPos.y}
                      fill="#FFFFFF"
                      fontSize="9.5"
                      fontWeight="900"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      transform={`rotate(${mid}, ${textPos.x}, ${textPos.y})`}
                    >
                      {seg.label}
                    </text>
                  </g>
                );
              })}
              <circle cx="120" cy="120" r="24" fill="#070B1A" stroke="#F5C451" strokeWidth="3.5" />
              <text
                x="120"
                y="122"
                fill="#F5C451"
                fontSize="16"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                👑
              </text>
            </svg>
          </div>
        </div>

        {/* Controls & Recent Spins */}
        <div className="space-y-4">
          {result && (
            <div className="rounded-2xl bg-gradient-to-r from-gold-500/20 to-emerald-500/15 border border-gold-400/50 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-black text-gold-300">
                  Today&apos;s Wheel Prize
                </p>
                <p className="text-lg font-black text-white flex items-center gap-1.5 mt-0.5">
                  <Coins className="w-5 h-5 text-gold-400" />
                  +{result.coins} Demo Coins
                  {result.xp ? <span className="text-xs text-emerald-300">& +{result.xp} XP</span> : null}
                </p>
              </div>
              <span className="text-2xl">🎉</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-3.5 py-2.5 text-xs text-red-200 font-semibold">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={!canSpin || spinning}
            onClick={handleSpin}
            className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 disabled:opacity-50 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
          >
            <RotateCw className={`w-4 h-4 ${spinning ? "animate-spin" : ""}`} />
            {spinning
              ? "Spinning the Royal Wheel..."
              : canSpin
                ? "SPIN FREE DAILY WHEEL"
                : "Come Back Tomorrow for Next Free Spin"}
          </button>

          {history.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
                Recent Spins
              </p>
              <div className="flex flex-wrap gap-1.5">
                {history.slice(0, 5).map((h) => (
                  <span
                    key={h.id}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-royal-950/80 border border-white/10 text-slate-200 font-semibold"
                  >
                    {h.dateKey}: <strong className="text-gold-300">{h.label}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
