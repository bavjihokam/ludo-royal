// Strategic Computer AI for Ludo Royal (Easy / Medium / Hard)

import {
  BASE_POS,
  HOME_COL_START,
  HOME_FINISH_POS,
  LAST_MAIN_POS,
  isTrackIndexSafe,
  toGlobalTrackIndex,
} from "./game-rules.js";

function distanceBehind(fromTrack, toTrack) {
  // How many steps from `fromTrack` clockwise to reach `toTrack` (1..51)
  const diff = (toTrack - fromTrack + 52) % 52;
  return diff === 0 ? 52 : diff;
}

function countThreatsAtTrack(state, myPlayer, trackIndex) {
  if (trackIndex === null || isTrackIndexSafe(trackIndex)) return 0;
  let threats = 0;
  for (const opp of state.players) {
    if (opp.userId === myPlayer.userId) continue;
    if (state.variant === "team2v2" && myPlayer.team && opp.team === myPlayer.team) continue;
    for (const pos of opp.tokens) {
      if (pos >= 0 && pos <= LAST_MAIN_POS) {
        const oppTrack = toGlobalTrackIndex(opp.color, pos);
        const dist = distanceBehind(oppTrack, trackIndex);
        if (dist >= 1 && dist <= 6 && pos + dist <= LAST_MAIN_POS) {
          threats += 1;
        }
      }
    }
  }
  return threats;
}

function findCapturableOpponents(state, myPlayer, destTrack) {
  if (destTrack === null || isTrackIndexSafe(destTrack)) return [];
  const targets = [];
  for (const opp of state.players) {
    if (opp.userId === myPlayer.userId) continue;
    if (state.variant === "team2v2" && myPlayer.team && opp.team === myPlayer.team) continue;
    for (const pos of opp.tokens) {
      if (pos >= 0 && pos <= LAST_MAIN_POS) {
        if (toGlobalTrackIndex(opp.color, pos) === destTrack) {
          targets.push({ opp, pos });
        }
      }
    }
  }
  return targets;
}

export function chooseAIMove(state, difficulty = "medium") {
  const player = state.players[state.turnIndex];
  const validMoves = state.validMoves || [];
  const dice = state.diceValue;

  if (!player || validMoves.length === 0) return null;
  if (validMoves.length === 1) return validMoves[0];

  const diff = String(difficulty || "medium").toLowerCase();

  // Easy AI: 45% random legal move, 55% basic heuristic (leave base / enter home)
  if (diff === "easy") {
    if (Math.random() < 0.45) {
      return validMoves[Math.floor(Math.random() * validMoves.length)];
    }
    let bestToken = validMoves[0];
    let bestScore = -Infinity;
    for (const idx of validMoves) {
      const from = player.tokens[idx];
      const to = from === BASE_POS ? 0 : from + dice;
      let score = Math.random() * 8;
      if (to === HOME_FINISH_POS) score += 35;
      if (from === BASE_POS) score += 20;
      if (score > bestScore) {
        bestScore = score;
        bestToken = idx;
      }
    }
    return bestToken;
  }

  // Medium & Hard AI: strategic multi-factor evaluation
  let bestToken = validMoves[0];
  let bestScore = -Infinity;

  for (const idx of validMoves) {
    const from = player.tokens[idx];
    const to = from === BASE_POS ? 0 : from + dice;
    const fromTrack = from >= 0 && from <= LAST_MAIN_POS ? toGlobalTrackIndex(player.color, from) : null;
    const toTrack = to >= 0 && to <= LAST_MAIN_POS ? toGlobalTrackIndex(player.color, to) : null;

    let score = 0;

    // 1. Finishing home is highest priority (+ bonus turn!)
    if (to === HOME_FINISH_POS) {
      score += 130;
    }

    // 2. Entering the protected home column
    if (from <= LAST_MAIN_POS && to >= HOME_COL_START && to < HOME_FINISH_POS) {
      score += 75;
    }

    // 3. Capturing an opponent token (+ bonus turn + setback proportional to opponent progress)
    const victims = findCapturableOpponents(state, player, toTrack);
    if (victims.length > 0) {
      const maxOppProgress = Math.max(...victims.map((v) => v.pos));
      score += 105 + (diff === "hard" ? maxOppProgress * 1.4 : maxOppProgress * 0.6);
    }

    // 4. Bringing a new token out of base on rolling 6
    if (from === BASE_POS && to === 0) {
      const activeCount = player.tokens.filter((p) => p >= 0 && p < HOME_FINISH_POS).length;
      score += activeCount === 0 ? 90 : activeCount === 1 ? 65 : 42;
    }

    // 5. Landing on a safe star / start cell
    if (toTrack !== null && isTrackIndexSafe(toTrack)) {
      score += 48;
    }

    // 6. Leaving a safe square when unnecessary (penalty on Hard)
    if (fromTrack !== null && isTrackIndexSafe(fromTrack) && to < HOME_COL_START) {
      score -= diff === "hard" ? 26 : 12;
    }

    // 7. Threat analysis: escape danger and avoid walking into danger
    const currentThreats = countThreatsAtTrack(state, player, fromTrack);
    const futureThreats = countThreatsAtTrack(state, player, toTrack);

    if (currentThreats > 0 && futureThreats === 0) {
      // Great escape! Weight higher for tokens that have traveled far
      score += 40 + from * (diff === "hard" ? 1.1 : 0.5);
    }
    if (futureThreats > 0) {
      score -= futureThreats * (diff === "hard" ? 32 + to * 0.7 : 18);
    }

    // 8. Hard AI: avoid stranding tokens near end & prefer advancing leading tokens safely
    if (diff === "hard") {
      score += to * 0.45;
      // Bonus for positioning 1..6 steps behind a vulnerable opponent
      if (toTrack !== null) {
        for (const opp of state.players) {
          if (opp.userId === player.userId) continue;
          if (state.variant === "team2v2" && player.team && opp.team === player.team) continue;
          for (const oppPos of opp.tokens) {
            if (oppPos >= 0 && oppPos <= LAST_MAIN_POS) {
              const oppTrack = toGlobalTrackIndex(opp.color, oppPos);
              if (!isTrackIndexSafe(oppTrack)) {
                const gap = distanceBehind(toTrack, oppTrack);
                if (gap >= 1 && gap <= 6) {
                  score += 14;
                }
              }
            }
          }
        }
      }
      score += Math.random() * 2; // Tiny tie-breaker
    } else {
      score += to * 0.2 + Math.random() * 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestToken = idx;
    }
  }

  return bestToken;
}
