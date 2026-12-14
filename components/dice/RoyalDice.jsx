"use client";

import { COLOR_THEMES } from "@/lib/game-rules";
import { getDiceSkinStyles } from "@/lib/cosmetics";

const PIP_POSITIONS = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export default function RoyalDice({
  value = 6,
  rolling = false,
  canRoll = false,
  accentColor = "red",
  diceSkin = null,
  onRoll,
  label = "TAP TO ROLL",
  size = "lg",
}) {
  const theme = COLOR_THEMES[accentColor] || COLOR_THEMES.red;
  const skin = getDiceSkinStyles(diceSkin, theme.hex, canRoll);
  const pips = PIP_POSITIONS[value] || PIP_POSITIONS[6];
  const boxSize =
    size === "sm"
      ? "w-14 h-14"
      : "w-[76px] h-[76px] sm:w-[84px] sm:h-[84px]";

  return (
    <button
      type="button"
      onClick={() => canRoll && !rolling && onRoll?.()}
      disabled={!canRoll || rolling}
      className={`group relative flex flex-col items-center justify-center gap-1.5 rounded-2xl p-2 transition touch-manipulation select-none shrink-0 ${
        canRoll ? "cursor-pointer active:scale-95" : "cursor-default opacity-85"
      }`}
      aria-label={canRoll ? "Roll Dice" : `Dice showing ${value || "-"}`}
    >
      {/* Active pulsing glow halo */}
      {canRoll && !rolling && (
        <span
          className="absolute inset-0 rounded-2xl animate-pulse pointer-events-none"
          style={{
            boxShadow: `0 0 32px ${theme.hex}BB, inset 0 0 14px ${theme.hex}66`,
            border: `2.5px solid ${theme.light}`,
          }}
        />
      )}

      <div
        className={`relative ${boxSize} rounded-2xl shadow-xl transition-transform ${
          rolling ? "animate-dice-shake" : canRoll ? "group-hover:scale-105" : ""
        }`}
        style={{
          background: skin.background,
          border: skin.border,
          boxShadow: skin.boxShadow,
        }}
      >
        <svg viewBox="0 0 100 100" width="100%" height="100%" className="w-full h-full block">
          {pips.map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx} cy={cy + 2.2} r="10" fill={skin.pipShadow} />
              <circle
                cx={cx}
                cy={cy}
                r="9.8"
                fill={value === 6 ? skin.sixPipColor : skin.pipColor}
              />
              <circle cx={cx - 2.5} cy={cy - 2.5} r="2.4" fill="rgba(255,255,255,0.5)" />
            </g>
          ))}
        </svg>
      </div>

      <span
        className={`text-xs font-black tracking-wider uppercase px-3 py-1 rounded-full ${
          canRoll
            ? "bg-gradient-to-r from-gold-400 to-gold-500 text-royal-950 shadow-gold"
            : "bg-royal-800 text-slate-200"
        }`}
      >
        {rolling ? "Rolling..." : canRoll ? label : `Rolled ${value || "-"}`}
      </span>
    </button>
  );
}
