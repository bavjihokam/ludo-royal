"use client";

import { COLOR_THEMES } from "@/lib/game-rules";

export default function LudoToken({
  x,
  y,
  color,
  tokenIndex,
  selectable = false,
  isHopping = false,
  shielded = false,
  stackCount = 1,
  tokenSkin = null,
  onClick,
}) {
  const theme = COLOR_THEMES[color] || COLOR_THEMES.red;
  const r = stackCount > 1 ? 0.37 : 0.44;
  const isGoldSkin = tokenSkin === "skin_token_gold";
  const isNeonSkin = tokenSkin === "skin_token_neon";

  return (
    <g
      transform={`translate(${x}, ${isHopping ? y - 0.16 : y}) scale(${isHopping ? 1.16 : 1})`}
      onClick={(e) => {
        e.stopPropagation();
        if (selectable && onClick) onClick(tokenIndex);
      }}
      style={{
        cursor: selectable ? "pointer" : "default",
        transition: "transform 175ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      {/* Generous invisible thumb tap area for Android touchscreens */}
      {selectable && <circle cx={0} cy={0} r={0.72} fill="transparent" />}

      {/* Bold golden pulsing selectable ring */}
      {selectable && (
        <>
          <circle
            cx={0}
            cy={0}
            r={r + 0.22}
            fill="rgba(253, 224, 141, 0.28)"
            stroke="#FDE08D"
            strokeWidth={0.12}
            className="animate-pulse"
          />
        </>
      )}

      {/* Drop shadow */}
      <ellipse cx={0} cy={r * 0.68} rx={r * 0.94} ry={r * 0.4} fill="rgba(0,0,0,0.42)" />

      {/* Equipped Cosmetic Aura Ring (Gold / Neon — 100% visual) */}
      {(isGoldSkin || isNeonSkin || shielded) && (
        <circle
          cx={0}
          cy={-0.06}
          r={r + (shielded ? 0.14 : 0.08)}
          fill={shielded ? "rgba(34,211,238,0.18)" : "none"}
          stroke={shielded ? "#38BDF8" : isGoldSkin ? "#FBBF24" : "#22D3EE"}
          strokeWidth={shielded ? 0.1 : 0.07}
          strokeDasharray={shielded ? "0.22 0.1" : undefined}
          opacity={0.95}
        />
      )}

      {/* Outer metallic rim */}
      <circle
        cx={0}
        cy={-0.06}
        r={r}
        fill={isGoldSkin ? "#B45309" : theme.dark}
        stroke={
          selectable
            ? "#FEF08A"
            : isGoldSkin
              ? "#FDE047"
              : isNeonSkin
                ? "#22D3EE"
                : "#FFFFFF"
        }
        strokeWidth={selectable ? 0.11 : 0.08}
      />

      {/* Inner vibrant jewel dome */}
      <circle cx={0} cy={-0.09} r={r * 0.78} fill={theme.hex} />

      {/* Glossy highlight */}
      <ellipse
        cx={-r * 0.24}
        cy={-r * 0.34}
        rx={r * 0.28}
        ry={r * 0.16}
        fill="rgba(255,255,255,0.7)"
      />

      {/* Crisp center crown pin */}
      <circle
        cx={0}
        cy={-0.08}
        r={r * 0.3}
        fill={isGoldSkin ? "#FDE047" : isNeonSkin ? "#67E8F9" : "#FFFBEB"}
        opacity="0.95"
      />

      {/* Stack multiplier badge when multiple tokens share cell */}
      {stackCount > 1 && (
        <g transform={`translate(${r * 0.72}, ${-r * 0.76})`}>
          <circle cx={0} cy={0} r={0.25} fill="#0F172A" stroke="#F8C856" strokeWidth={0.06} />
          <text
            x={0}
            y={0.09}
            textAnchor="middle"
            fontSize="0.28"
            fontWeight="900"
            fill="#FFFFFF"
          >
            {stackCount}
          </text>
        </g>
      )}
    </g>
  );
}
