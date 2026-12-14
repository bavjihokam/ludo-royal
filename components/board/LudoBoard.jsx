"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COLOR_THEMES,
  HOME_COLUMNS,
  MAGIC_TRACK_INDICES,
  MAIN_TRACK,
  STAR_TRACK_INDICES,
  START_INDEX,
  YARD_SLOTS,
  getTokenGridCoords,
} from "@/lib/game-rules";
import LudoToken from "@/components/tokens/LudoToken";
import { getBoardThemeStyles } from "@/lib/cosmetics";
import { soundManager } from "@/lib/sound";

function StarIcon({ cx, cy, color = "#F59E0B" }) {
  return (
    <polygon
      points={`${cx},${cy - 0.3} ${cx + 0.09},${cy - 0.1} ${cx + 0.3},${cy - 0.08} ${cx + 0.14},${cy + 0.06} ${cx + 0.19},${cy + 0.28} ${cx},${cy + 0.16} ${cx - 0.19},${cy + 0.28} ${cx - 0.14},${cy + 0.06} ${cx - 0.3},${cy - 0.08} ${cx - 0.09},${cy - 0.1}`}
      fill={color}
      stroke="#FFFFFF"
      strokeWidth={0.03}
    />
  );
}

const START_COLORS_BY_INDEX = {
  [START_INDEX.red]: COLOR_THEMES.red.hex,
  [START_INDEX.green]: COLOR_THEMES.green.hex,
  [START_INDEX.yellow]: COLOR_THEMES.yellow.hex,
  [START_INDEX.blue]: COLOR_THEMES.blue.hex,
};

const STACK_OFFSETS = [
  [-0.18, -0.14],
  [0.18, -0.14],
  [-0.18, 0.16],
  [0.18, 0.16],
  [0, 0],
];

export default function LudoBoard({
  gameState,
  canSelectToken = false,
  onSelectToken,
  equipped = null,
}) {
  const boardStyles = getBoardThemeStyles(equipped?.boardTheme);
  const [animOverride, setAnimOverride] = useState(null);
  const [burstFx, setBurstFx] = useState(null);
  const lastSeqRef = useRef(0);

  // Trigger smooth step-by-step hopping animation whenever server emits a new move
  useEffect(() => {
    if (!gameState || !gameState.lastEvent) return;
    if (gameState.moveSeq === lastSeqRef.current) return;
    lastSeqRef.current = gameState.moveSeq;

    const ev = gameState.lastEvent;
    if (ev.stepPath && ev.stepPath.length > 0 && ev.actorId !== undefined) {
      let stepIdx = 0;
      let cancelled = false;
      const key = `${ev.actorId}:${ev.tokenIndex}`;

      const tick = () => {
        if (cancelled) return;
        const coords = ev.stepPath[stepIdx];
        if (!coords) {
          setAnimOverride(null);
          const lastCell = ev.stepPath[ev.stepPath.length - 1];
          if (ev.type === "GAME_WON") {
            soundManager.play("win");
            setBurstFx({ x: 7.5, y: 7.5, color: "#FACC15", emoji: "👑", id: Date.now() });
          } else if (ev.type === "CAPTURE") {
            soundManager.play("capture");
            if (lastCell) {
              setBurstFx({ x: lastCell[1] + 0.5, y: lastCell[0] + 0.5, color: "#EF4444", emoji: "💥", id: Date.now() });
            }
          } else if (ev.type === "TOKEN_HOME") {
            soundManager.play("safe");
            setBurstFx({ x: 7.5, y: 7.5, color: "#FDE047", emoji: "⭐", id: Date.now() });
          } else if (ev.type === "LANDED_SAFE") {
            soundManager.play("safe");
          }
          setTimeout(() => setBurstFx(null), 1050);
          return;
        }
        setAnimOverride({ key, row: coords[0], col: coords[1] });
        soundManager.play("move");
        stepIdx += 1;
        setTimeout(tick, 190);
      };

      tick();
      return () => {
        cancelled = true;
      };
    } else if (ev.type === "DICE_ROLLED" || ev.type === "NO_MOVES" || ev.type === "THREE_SIXES_FORFEIT") {
      soundManager.play("dice");
    } else if (ev.type === "GAME_WON") {
      soundManager.play("win");
    }
  }, [gameState]);

  const activePlayer = gameState?.players?.[gameState.turnIndex] || null;
  const validMovesSet = useMemo(
    () => new Set(canSelectToken ? gameState?.validMoves || [] : []),
    [canSelectToken, gameState?.validMoves]
  );

  // Build render list with grouping & micro-offsets for stacked tokens
  const renderedTokens = useMemo(() => {
    if (!gameState?.players) return [];
    const raw = [];

    for (const player of gameState.players) {
      for (let tIdx = 0; tIdx < player.tokens.length; tIdx++) {
        const key = `${player.userId}:${tIdx}`;
        let coords;
        if (animOverride && animOverride.key === key) {
          coords = [animOverride.row, animOverride.col];
        } else {
          coords = getTokenGridCoords(player.color, player.tokens[tIdx], tIdx);
        }

        const isActiveOwner = activePlayer && player.userId === activePlayer.userId;
        const selectable = Boolean(isActiveOwner && validMovesSet.has(tIdx));

        raw.push({
          key,
          userId: player.userId,
          color: player.color,
          tokenIndex: tIdx,
          row: coords[0],
          col: coords[1],
          selectable,
          shielded: Array.isArray(player.shieldedTokens) && player.shieldedTokens.includes(tIdx),
          cellKey: `${Math.round(coords[0] * 10)}_${Math.round(coords[1] * 10)}`,
        });
      }
    }

    // Group by occupied cell for clean stacking offsets
    const groups = new Map();
    for (const item of raw) {
      if (!groups.has(item.cellKey)) groups.set(item.cellKey, []);
      groups.get(item.cellKey).push(item);
    }

    const positioned = [];
    for (const items of groups.values()) {
      const count = items.length;
      items.forEach((item, idx) => {
        let dx = 0;
        let dy = 0;
        if (count > 1) {
          const offset = STACK_OFFSETS[idx % STACK_OFFSETS.length];
          dx = offset[0];
          dy = offset[1];
        }
        positioned.push({
          ...item,
          x: item.col + 0.5 + dx,
          y: item.row + 0.5 + dy,
          stackCount: count > 1 && idx === items.length - 1 ? count : 1,
        });
      });
    }

    // Ensure selectable tokens render on top for effortless tapping
    positioned.sort((a, b) => Number(a.selectable) - Number(b.selectable));
    return positioned;
  }, [gameState, animOverride, activePlayer, validMovesSet]);

  const yardDefs = [
    { color: "red", x: 0, y: 0 },
    { color: "green", x: 9, y: 0 },
    { color: "yellow", x: 9, y: 9 },
    { color: "blue", x: 0, y: 9 },
  ];

  const playerByColor = useMemo(() => {
    const map = {};
    for (const p of gameState?.players || []) {
      map[p.color] = p;
    }
    return map;
  }, [gameState?.players]);

  return (
    <div
      className={`ludo-board-shell relative mx-auto rounded-2xl p-1 sm:p-2 bg-gradient-to-br ${boardStyles.shellClass} shadow-royal select-none touch-manipulation`}
    >
      <svg
        viewBox="0 0 15 15"
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full rounded-xl block"
        style={{ backgroundColor: boardStyles.boardBg }}
        role="img"
        aria-label="Ludo Royal Game Board"
      >
        {/* Outer board background */}
        <rect x={0} y={0} width={15} height={15} fill={boardStyles.boardBg} />

        {/* 52 Main Track Cells */}
        {MAIN_TRACK.map(([row, col], idx) => {
          const startFill = START_COLORS_BY_INDEX[idx];
          const isStar = STAR_TRACK_INDICES.has(idx);
          const isMagicCell = gameState?.variant === "magic" && MAGIC_TRACK_INDICES.has(idx);
          return (
            <g key={`track-${idx}`}>
              <rect
                x={col}
                y={row}
                width={1}
                height={1}
                fill={
                  startFill ||
                  (isMagicCell ? "#3B0764" : isStar ? boardStyles.starCellBg : boardStyles.cellBg)
                }
                stroke={isMagicCell ? "#E879F9" : boardStyles.cellStroke}
                strokeWidth={isMagicCell ? 0.07 : 0.045}
              />
              {startFill && <StarIcon cx={col + 0.5} cy={row + 0.5} color="#FFFFFF" />}
              {isStar && <StarIcon cx={col + 0.5} cy={row + 0.5} color={boardStyles.starColor} />}
              {isMagicCell && (
                <text
                  x={col + 0.5}
                  y={row + 0.72}
                  textAnchor="middle"
                  fontSize="0.62"
                  fontWeight="900"
                  fill="#F0ABFC"
                >
                  ?
                </text>
              )}
            </g>
          );
        })}

        {/* 4 Colored Home Columns */}
        {Object.entries(HOME_COLUMNS).map(([color, cells]) => {
          const theme = COLOR_THEMES[color];
          return cells.map(([row, col], i) => (
            <rect
              key={`home-${color}-${i}`}
              x={col}
              y={row}
              width={1}
              height={1}
              fill={theme.hex}
              fillOpacity={0.86}
              stroke="#FFFFFF"
              strokeWidth={0.045}
            />
          ));
        })}

        {/* 4 Corner Player Yards (6x6 each) */}
        {yardDefs.map(({ color, x, y }) => {
          const theme = COLOR_THEMES[color];
          const occupant = playerByColor[color];
          const isTurn = activePlayer?.color === color && gameState?.status === "active";

          return (
            <g key={`yard-${color}`}>
              {/* Main yard block */}
              <rect
                x={x}
                y={y}
                width={6}
                height={6}
                fill={theme.hex}
                stroke={isTurn ? "#FDE08D" : theme.dark}
                strokeWidth={isTurn ? 0.16 : 0.08}
              />
              {/* Active turn subtle luminous border */}
              {isTurn && (
                <rect
                  x={x + 0.14}
                  y={y + 0.14}
                  width={5.72}
                  height={5.72}
                  rx={0.28}
                  fill="none"
                  stroke="#FFF7CC"
                  strokeWidth={0.11}
                  className="animate-pulse"
                />
              )}

              {/* Inner sanctuary box */}
              <rect
                x={x + 0.85}
                y={y + 0.85}
                width={4.3}
                height={4.3}
                rx={0.55}
                fill={boardStyles.yardInnerBg}
                stroke={theme.dark}
                strokeWidth={0.06}
              />

              {/* 4 Circular Base Pads */}
              {YARD_SLOTS[color].map(([r, c], slotIdx) => (
                <g key={`pad-${color}-${slotIdx}`}>
                  <circle
                    cx={c + 0.5}
                    cy={r + 0.5}
                    r={0.58}
                    fill={theme.soft}
                    stroke={theme.hex}
                    strokeWidth={0.07}
                  />
                  <circle cx={c + 0.5} cy={r + 0.5} r={0.18} fill={theme.hex} opacity={0.25} />
                </g>
              ))}

              {/* Corner Player Name Label */}
              <rect
                x={x + 0.45}
                y={y < 5 ? y + 0.12 : y + 5.24}
                width={5.1}
                height={0.62}
                rx={0.26}
                fill="rgba(7,11,26,0.8)"
              />
              <text
                x={x + 3}
                y={y < 5 ? y + 0.56 : y + 5.68}
                textAnchor="middle"
                fontSize="0.41"
                fontWeight="800"
                fill={occupant ? "#FFFFFF" : "rgba(255,255,255,0.45)"}
              >
                {occupant ? occupant.username.slice(0, 13) : "Empty"}
              </text>
            </g>
          );
        })}

        {/* Center 3x3 Royal Home Triangles */}
        <g>
          {/* Red Left */}
          <polygon points="6,6 7.5,7.5 6,9" fill={COLOR_THEMES.red.hex} stroke="#FFFFFF" strokeWidth={0.05} />
          {/* Green Top */}
          <polygon points="6,6 9,6 7.5,7.5" fill={COLOR_THEMES.green.hex} stroke="#FFFFFF" strokeWidth={0.05} />
          {/* Yellow Right */}
          <polygon points="9,6 9,9 7.5,7.5" fill={COLOR_THEMES.yellow.hex} stroke="#FFFFFF" strokeWidth={0.05} />
          {/* Blue Bottom */}
          <polygon points="6,9 7.5,7.5 9,9" fill={COLOR_THEMES.blue.hex} stroke="#FFFFFF" strokeWidth={0.05} />

          {/* Center Royal Medallion */}
          <circle cx={7.5} cy={7.5} r={0.62} fill="#0D1430" stroke="#F8C856" strokeWidth={0.09} />
          <path
            d="M7.15 7.72 L7.08 7.3 L7.33 7.46 L7.5 7.18 L7.67 7.46 L7.92 7.3 L7.85 7.72 Z"
            fill="#F8C856"
          />
        </g>

        {/* All Player Tokens (animated + selectable halo on top) */}
        {renderedTokens.map((t) => (
          <LudoToken
            key={t.key}
            x={t.x}
            y={t.y}
            color={t.color}
            tokenIndex={t.tokenIndex}
            selectable={t.selectable}
            isHopping={Boolean(animOverride && animOverride.key === t.key)}
            shielded={t.shielded}
            stackCount={t.stackCount}
            tokenSkin={equipped?.tokenSkin || null}
            onClick={onSelectToken}
          />
        ))}

        {/* Capture / Home Entry Juicy Shockwave Burst */}
        {burstFx && (
          <g key={burstFx.id} transform={`translate(${burstFx.x}, ${burstFx.y})`} style={{ pointerEvents: "none" }}>
            <circle cx={0} cy={0} r={0.95} fill="none" stroke={burstFx.color} strokeWidth={0.14} opacity={0.85} className="animate-ping" />
            <circle cx={0} cy={0} r={0.55} fill={burstFx.color} opacity={0.28} />
            <text x={0} y={0.22} textAnchor="middle" fontSize="0.85">
              {burstFx.emoji}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
