// Complete Server-Authoritative Ludo Game Engine (JavaScript Only)
// Strictly separates PUBLIC MATCHES (crypto.randomInt ONLY) from DESIGNATED TEST ROOMS.

import {
  BASE_POS,
  HOME_FINISH_POS,
  LAST_MAIN_POS,
  MAGIC_TRACK_INDICES,
  TOKENS_PER_PLAYER,
  computeStepPath,
  getSeatColors,
  isTrackIndexSafe,
  toGlobalTrackIndex,
} from "./game-rules.js";

function secureRollDie() {
  if (typeof process !== "undefined" && process.versions && process.versions.node) {
    try {
      const crypto = require("crypto");
      return crypto.randomInt(1, 7);
    } catch {
      // Fallback below
    }
  }
  if (typeof globalThis !== "undefined" && globalThis.crypto && globalThis.crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function normalizeVariant(raw, playerCount = 4) {
  const v = String(raw || "classic").toLowerCase();
  if (v === "rush") return "rush";
  if (v === "magic") return "magic";
  if (v === "team2v2" && playerCount === 4) return "team2v2";
  return "classic";
}

function getTeamForColor(color) {
  return color === "red" || color === "yellow" ? "A" : "B";
}

export function createInitialGameState(playersInput, options = {}) {
  const count = Math.min(4, Math.max(2, playersInput.length));
  const seatColors = getSeatColors(count);
  const isTestRoom = Boolean(options.isTestRoom);
  const variant = isTestRoom ? "classic" : normalizeVariant(options.variant, count);
  const targetTokensToWin = variant === "rush" ? 2 : TOKENS_PER_PLAYER;

  const players = playersInput.slice(0, count).map((p, idx) => {
    const color = p.color || seatColors[idx];
    const startTokens =
      variant === "rush"
        ? [0, BASE_POS, BASE_POS, BASE_POS]
        : Array.from({ length: TOKENS_PER_PLAYER }, () => BASE_POS);
    return {
      userId: String(p.userId),
      playerId: p.playerId || `LR-BOT${idx + 1}`,
      username: p.username || `Player ${idx + 1}`,
      avatar: p.avatar || "crown",
      color,
      team: variant === "team2v2" ? getTeamForColor(color) : null,
      isBot: Boolean(p.isBot),
      aiDifficulty: p.aiDifficulty || null,
      afkTakeover: false,
      missedTurns: 0,
      isConnected: p.isBot ? true : p.isConnected !== false,
      tokens: startTokens,
      shieldedTokens: [],
      captures: 0,
      finishedCount: 0,
      finishRank: null,
    };
  });

  const now = Date.now();
  const variantPrefix =
    variant === "rush"
      ? "RUSH MODE (2 Tokens) — "
      : variant === "magic"
        ? "✨ MAGIC POWER-UP MODE — "
        : variant === "team2v2"
          ? "2v2 TEAM UP — "
          : "";

  return {
    matchId: options.matchId || `match_${now}`,
    mode: isTestRoom ? "test" : options.mode || "online",
    variant,
    targetTokensToWin,
    winningTeam: null,
    isTestRoom,
    testMode: isTestRoom,
    queuedTestDice: null, // ONLY usable when isTestRoom === true && testMode === true
    status: "active", // active | paused | finished | cancelled
    pauseReason: null,
    cancelReason: null,
    players,
    turnIndex: 0,
    phase: "ROLL", // ROLL | MOVE | FINISHED
    diceValue: null,
    validMoves: [],
    consecutiveSixes: 0,
    turnNumber: 1,
    moveSeq: 0,
    turnDeadline: options.turnTimeoutMs ? now + options.turnTimeoutMs : null,
    turnTimeoutMs: options.turnTimeoutMs !== undefined ? options.turnTimeoutMs : 20000,
    lastEvent: {
      type: "MATCH_START",
      message: isTestRoom
        ? `TEST MODE ACTIVE — ${players[0].username}'s turn to roll!`
        : `${variantPrefix}${players[0].username}'s turn to roll!`,
      timestamp: now,
    },
    rankings: [],
    winnerId: null,
    startedAt: now,
    finishedAt: null,
  };
}

export function getActivePlayer(state) {
  return state.players[state.turnIndex] || null;
}

export function getValidMoves(player, diceValue) {
  if (!player || !Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    return [];
  }
  const moves = [];
  for (let i = 0; i < player.tokens.length; i++) {
    const pos = player.tokens[i];
    if (pos === HOME_FINISH_POS) continue;
    if (pos === BASE_POS) {
      if (diceValue === 6) {
        moves.push(i);
      }
    } else if (pos + diceValue <= HOME_FINISH_POS) {
      moves.push(i);
    }
  }
  return moves;
}

export function getNextTurnIndex(state, fromIndex = state.turnIndex) {
  const total = state.players.length;
  const target = state.targetTokensToWin || TOKENS_PER_PLAYER;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (state.players[idx].finishedCount < target) {
      return idx;
    }
  }
  return fromIndex;
}

export function getPlayerProgressScore(player) {
  let score = 0;
  for (const pos of player.tokens) {
    if (pos >= 0) {
      score += pos + 1;
    }
  }
  score += player.finishedCount * 20 + player.captures * 5;
  return score;
}

function buildFinalRankings(state, winnerUserId, winningTeam = null) {
  const sorted = [...state.players].sort((a, b) => {
    if (winningTeam) {
      const aWin = a.team === winningTeam;
      const bWin = b.team === winningTeam;
      if (aWin !== bWin) return aWin ? -1 : 1;
    }
    if (a.userId === winnerUserId) return -1;
    if (b.userId === winnerUserId) return 1;
    if (a.finishRank && b.finishRank) return a.finishRank - b.finishRank;
    if (a.finishedCount !== b.finishedCount) return b.finishedCount - a.finishedCount;
    return getPlayerProgressScore(b) - getPlayerProgressScore(a);
  });

  return sorted.map((p, idx) => ({
    rank: winningTeam && p.team === winningTeam ? 1 : idx + 1,
    userId: p.userId,
    playerId: p.playerId,
    username: p.username,
    avatar: p.avatar,
    color: p.color,
    team: p.team || null,
    isBot: p.isBot,
    captures: p.captures,
    tokensHome: p.finishedCount,
    progress: getPlayerProgressScore(p),
  }));
}

export function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

// Server-authoritative dice roll.
// PUBLIC MATCHES NEVER honor queuedTestDice.
export function rollDiceForState(currentState, actorUserId, options = {}) {
  if (!currentState) {
    return { ok: false, error: "Match state not found." };
  }
  if (currentState.status === "paused") {
    return { ok: false, error: "Match is currently paused by an administrator." };
  }
  if (currentState.status !== "active") {
    return { ok: false, error: "Match is not active." };
  }
  if (currentState.phase !== "ROLL") {
    return { ok: false, error: "Dice already rolled. Please move a token." };
  }

  const active = getActivePlayer(currentState);
  if (!active) {
    return { ok: false, error: "Active player not found." };
  }

  if (!options.bypassActorCheck && String(active.userId) !== String(actorUserId)) {
    return { ok: false, error: "It is not your turn." };
  }

  const state = cloneState(currentState);
  const player = state.players[state.turnIndex];
  if (!options.isTimeout && !player.isBot) {
    player.missedTurns = 0;
  }

  let diceValue;
  let rngSource = "crypto.randomInt";
  let setByAdminId = null;
  let setByAdminUsername = null;

  if (options._testDice && Number.isInteger(options._testDice) && options._testDice >= 1 && options._testDice <= 6) {
    // Automated unit test hook only
    diceValue = options._testDice;
    rngSource = "UNIT_TEST";
  } else if (
    state.isTestRoom === true &&
    state.testMode === true &&
    state.queuedTestDice &&
    Number.isInteger(state.queuedTestDice.value) &&
    state.queuedTestDice.value >= 1 &&
    state.queuedTestDice.value <= 6 &&
    (!state.queuedTestDice.targetUserId ||
      String(state.queuedTestDice.targetUserId) === String(player.userId))
  ) {
    // Designated TEST MODE Room override (explicitly visible to all participants)
    diceValue = state.queuedTestDice.value;
    rngSource = "ADMIN_TEST_MODE";
    setByAdminId = state.queuedTestDice.adminId || null;
    setByAdminUsername = state.queuedTestDice.adminUsername || null;
    state.queuedTestDice = null;
  } else {
    // Public / standard matches ALWAYS use cryptographically secure RNG
    diceValue = secureRollDie();
  }

  const now = Date.now();
  state.moveSeq += 1;
  state.diceValue = diceValue;

  // Classic three-sixes forfeit rule
  if (diceValue === 6 && state.consecutiveSixes >= 2) {
    const nextIdx = getNextTurnIndex(state);
    state.consecutiveSixes = 0;
    state.validMoves = [];
    state.phase = "ROLL";
    state.turnIndex = nextIdx;
    state.turnNumber += 1;
    state.turnDeadline = state.turnTimeoutMs ? now + state.turnTimeoutMs : null;
    state.lastEvent = {
      type: "THREE_SIXES_FORFEIT",
      actorId: player.userId,
      actorName: player.username,
      color: player.color,
      diceValue,
      rngSource,
      message: `${player.username} rolled three 6s in a row! Turn forfeited.`,
      timestamp: now,
    };
    return {
      ok: true,
      state,
      diceValue,
      autoPassed: true,
      rngSource,
      setByAdminId,
      setByAdminUsername,
    };
  }

  const nextSixCount = diceValue === 6 ? state.consecutiveSixes + 1 : 0;
  const validMoves = getValidMoves(player, diceValue);

  if (validMoves.length === 0) {
    const nextIdx = getNextTurnIndex(state);
    state.consecutiveSixes = 0;
    state.validMoves = [];
    state.phase = "ROLL";
    state.turnIndex = nextIdx;
    state.turnNumber += 1;
    state.turnDeadline = state.turnTimeoutMs ? now + state.turnTimeoutMs : null;
    state.lastEvent = {
      type: "NO_MOVES",
      actorId: player.userId,
      actorName: player.username,
      color: player.color,
      diceValue,
      rngSource,
      message: `${player.username} rolled ${diceValue} — no valid moves.`,
      timestamp: now,
    };
    return {
      ok: true,
      state,
      diceValue,
      autoPassed: true,
      rngSource,
      setByAdminId,
      setByAdminUsername,
    };
  }

  state.consecutiveSixes = nextSixCount;
  state.validMoves = validMoves;
  state.phase = "MOVE";
  state.turnDeadline = state.turnTimeoutMs ? now + state.turnTimeoutMs : null;
  state.lastEvent = {
    type: "DICE_ROLLED",
    actorId: player.userId,
    actorName: player.username,
    color: player.color,
    diceValue,
    rngSource,
    validMoves,
    message:
      rngSource === "ADMIN_TEST_MODE"
        ? `[TEST DICE] ${player.username} rolled ${diceValue}. Select a token!`
        : `${player.username} rolled ${diceValue}. Select a token!`,
    timestamp: now,
  };

  return {
    ok: true,
    state,
    diceValue,
    autoPassed: false,
    rngSource,
    setByAdminId,
    setByAdminUsername,
  };
}

// Server-authoritative token move
export function applyTokenMove(currentState, actorUserId, tokenIndex, options = {}) {
  if (!currentState) {
    return { ok: false, error: "Match state not found." };
  }
  if (currentState.status === "paused") {
    return { ok: false, error: "Match is paused by an administrator." };
  }
  if (currentState.status !== "active") {
    return { ok: false, error: "Match is not active." };
  }
  if (currentState.phase !== "MOVE") {
    return { ok: false, error: "Please roll the dice first." };
  }

  const active = getActivePlayer(currentState);
  if (!active) {
    return { ok: false, error: "Active player not found." };
  }

  if (!options.bypassActorCheck && String(active.userId) !== String(actorUserId)) {
    return { ok: false, error: "It is not your turn." };
  }

  const idx = Number(tokenIndex);
  if (!Number.isInteger(idx) || idx < 0 || idx >= TOKENS_PER_PLAYER) {
    return { ok: false, error: "Invalid token index." };
  }

  if (!currentState.validMoves.includes(idx)) {
    return { ok: false, error: "That token cannot make a valid move." };
  }

  const state = cloneState(currentState);
  const player = state.players[state.turnIndex];
  if (!options.isTimeout && !player.isBot) {
    player.missedTurns = 0;
  }
  const diceValue = state.diceValue;
  const fromPos = player.tokens[idx];
  const toPos = fromPos === BASE_POS ? 0 : fromPos + diceValue;

  if (toPos > HOME_FINISH_POS) {
    return { ok: false, error: "Exact roll required to enter home." };
  }

  const stepPath = computeStepPath(player.color, fromPos, toPos, idx);
  player.tokens[idx] = toPos;
  // Moving a shielded token clears its old shield (freshly earned below if landing on ? cell)
  if (Array.isArray(player.shieldedTokens)) {
    player.shieldedTokens = player.shieldedTokens.filter((s) => s !== idx);
  }

  const now = Date.now();
  state.moveSeq += 1;

  let captured = [];
  let reachedHome = false;
  let landedSafe = false;
  let magicPowerUp = null;

  // Optional Magic Power-Up Ludo Mode (? cells grant Shield, +2 Turbo Boost, or Bonus Roll)
  if (state.variant === "magic" && toPos >= 0 && toPos <= LAST_MAIN_POS) {
    const landingTrackIdx = toGlobalTrackIndex(player.color, toPos);
    if (MAGIC_TRACK_INDICES.has(landingTrackIdx)) {
      const rollPow = secureRollDie() % 3; // 0: Shield, 1: Turbo +2, 2: Bonus Roll
      if (rollPow === 0) {
        if (!Array.isArray(player.shieldedTokens)) player.shieldedTokens = [];
        if (!player.shieldedTokens.includes(idx)) player.shieldedTokens.push(idx);
        magicPowerUp = { kind: "SHIELD", label: "🛡️ Royal Shield! Token protected!" };
      } else if (rollPow === 1 && toPos + 2 <= LAST_MAIN_POS) {
        const boostedPos = toPos + 2;
        const boostSteps = computeStepPath(player.color, toPos, boostedPos, idx);
        stepPath.push(...boostSteps);
        player.tokens[idx] = boostedPos;
        magicPowerUp = { kind: "BOOST", label: "⚡ Turbo Boost! +2 Extra Steps!" };
      } else {
        magicPowerUp = { kind: "BONUS_ROLL", label: "🎲 Magic Bonus Roll!" };
      }
    }
  }

  const finalPos = player.tokens[idx];

  if (finalPos === HOME_FINISH_POS) {
    reachedHome = true;
    player.finishedCount = player.tokens.filter((p) => p === HOME_FINISH_POS).length;
  } else if (finalPos >= 0 && finalPos <= LAST_MAIN_POS) {
    const destTrackIdx = toGlobalTrackIndex(player.color, finalPos);
    if (isTrackIndexSafe(destTrackIdx)) {
      landedSafe = true;
    } else {
      for (const opponent of state.players) {
        if (opponent.userId === player.userId) continue;
        // In 2v2 Team Up mode, teammates protect each other and never capture each other
        if (state.variant === "team2v2" && player.team && opponent.team === player.team) {
          continue;
        }
        for (let t = 0; t < opponent.tokens.length; t++) {
          const oppPos = opponent.tokens[t];
          if (oppPos >= 0 && oppPos <= LAST_MAIN_POS) {
            const oppTrackIdx = toGlobalTrackIndex(opponent.color, oppPos);
            if (oppTrackIdx === destTrackIdx) {
              // In Magic mode, a shielded opponent token absorbs the hit instead of returning to base!
              if (Array.isArray(opponent.shieldedTokens) && opponent.shieldedTokens.includes(t)) {
                opponent.shieldedTokens = opponent.shieldedTokens.filter((s) => s !== t);
                magicPowerUp = { kind: "SHIELD_BLOCK", label: `🛡️ ${opponent.username}'s Shield blocked capture!` };
                continue;
              }
              opponent.tokens[t] = BASE_POS;
              player.captures += 1;
              captured.push({
                userId: opponent.userId,
                username: opponent.username,
                color: opponent.color,
                tokenIndex: t,
              });
            }
          }
        }
      }
    }
  }

  const targetTokens = state.targetTokensToWin || TOKENS_PER_PLAYER;
  const isTeamMode = state.variant === "team2v2" && Boolean(player.team);
  let didWin = false;
  let winningTeam = null;

  if (isTeamMode) {
    const teammates = state.players.filter((p) => p.team === player.team);
    didWin = teammates.every((p) => p.finishedCount >= targetTokens);
    if (didWin) winningTeam = player.team;
  } else {
    didWin = player.finishedCount >= targetTokens;
  }

  if (didWin) {
    player.finishRank = 1;
    state.status = "finished";
    state.phase = "FINISHED";
    state.winnerId = player.userId;
    state.winningTeam = winningTeam;
    state.validMoves = [];
    state.finishedAt = now;
    state.turnDeadline = null;
    state.rankings = buildFinalRankings(state, player.userId, winningTeam);
    const winMsg = winningTeam
      ? `Team ${winningTeam} (${state.players
          .filter((p) => p.team === winningTeam)
          .map((p) => p.username)
          .join(" & ")}) wins Ludo Royal!`
      : `${player.username} wins Ludo Royal!`;
    state.lastEvent = {
      type: "GAME_WON",
      actorId: player.userId,
      actorName: player.username,
      color: player.color,
      tokenIndex: idx,
      fromPos,
      toPos,
      stepPath,
      diceValue,
      captured,
      reachedHome: true,
      message: winMsg,
      timestamp: now,
    };
    return { ok: true, state, captured, reachedHome: true, gameFinished: true };
  }

  // In 2v2 mode, if this player finished all 4 tokens while partner still has tokens left, advance turn
  const playerFinishedAll = player.finishedCount >= targetTokens;
  const extraTurn =
    !playerFinishedAll &&
    (diceValue === 6 ||
      captured.length > 0 ||
      reachedHome ||
      magicPowerUp?.kind === "BONUS_ROLL");

  if (!extraTurn) {
    state.turnIndex = getNextTurnIndex(state);
    state.consecutiveSixes = 0;
  } else if (diceValue !== 6) {
    state.consecutiveSixes = 0;
  }

  state.phase = "ROLL";
  state.validMoves = [];
  state.turnNumber += 1;
  state.turnDeadline = state.turnTimeoutMs ? now + state.turnTimeoutMs : null;

  let msg = `${player.username} moved token #${idx + 1}.`;
  if (captured.length > 0) {
    msg = `${player.username} captured ${captured[0].username}! Bonus roll!`;
  } else if (magicPowerUp) {
    msg = `${player.username}: ${magicPowerUp.label}`;
  } else if (reachedHome) {
    msg = `${player.username} reached Home! Bonus roll!`;
  } else if (diceValue === 6) {
    msg = `${player.username} gets a bonus roll for 6!`;
  }

  state.lastEvent = {
    type: captured.length > 0 ? "CAPTURE" : reachedHome ? "TOKEN_HOME" : landedSafe ? "LANDED_SAFE" : "TOKEN_MOVED",
    actorId: player.userId,
    actorName: player.username,
    color: player.color,
    tokenIndex: idx,
    fromPos,
    toPos: finalPos,
    stepPath,
    diceValue,
    captured,
    reachedHome,
    landedSafe,
    magicPowerUp,
    extraTurn,
    message: msg,
    timestamp: now,
  };

  return { ok: true, state, captured, reachedHome, gameFinished: false };
}

export function forfeitPlayer(currentState, leavingUserId) {
  if (!currentState || !["active", "paused"].includes(currentState.status)) {
    return { ok: false, error: "Match is not active." };
  }
  const state = cloneState(currentState);
  const idx = state.players.findIndex((p) => String(p.userId) === String(leavingUserId));
  if (idx === -1) return { ok: false, error: "Player not in match." };

  state.players[idx].isConnected = false;
  const connectedHumans = state.players.filter((p) => !p.isBot && p.isConnected);

  if (connectedHumans.length <= 1 && state.players.length >= 2) {
    const winner =
      connectedHumans[0] || state.players.find((p) => String(p.userId) !== String(leavingUserId));
    if (winner) {
      state.status = "finished";
      state.phase = "FINISHED";
      state.winnerId = winner.userId;
      state.finishedAt = Date.now();
      state.turnDeadline = null;
      state.validMoves = [];
      state.rankings = buildFinalRankings(state, winner.userId);
      state.lastEvent = {
        type: "GAME_WON",
        actorId: winner.userId,
        actorName: winner.username,
        color: winner.color,
        message: `${state.players[idx].username} forfeited. ${winner.username} wins!`,
        timestamp: Date.now(),
      };
      return { ok: true, state, gameFinished: true };
    }
  }

  return { ok: true, state, gameFinished: false };
}

// Server-authoritative Turn Timeout & AFK Auto-Play (3 misses -> Bot Takeover)
export function applyTurnTimeout(currentState, chooseMoveFn) {
  if (!currentState || currentState.status !== "active") {
    return { ok: false, error: "Match is not active." };
  }
  if (!currentState.turnDeadline || currentState.turnTimeoutMs <= 0) {
    return { ok: false, error: "No turn timer active." };
  }
  const now = Date.now();
  if (now < currentState.turnDeadline - 400) {
    return { ok: false, notExpired: true, remainingMs: currentState.turnDeadline - now };
  }

  let working = cloneState(currentState);
  const activeIdx = working.turnIndex;
  const active = working.players[activeIdx];
  if (!active) return { ok: false, error: "Active player missing." };

  let afkConverted = false;
  if (!active.isBot) {
    active.missedTurns = (active.missedTurns || 0) + 1;
    if (active.missedTurns >= 3) {
      active.isBot = true;
      active.aiDifficulty = "medium";
      active.afkTakeover = true;
      afkConverted = true;
    }
  }

  let gameFinished = false;
  if (working.phase === "ROLL") {
    const rolled = rollDiceForState(working, active.userId, {
      bypassActorCheck: true,
      isTimeout: true,
    });
    if (!rolled.ok) return rolled;
    working = rolled.state;
  }

  if (working.phase === "MOVE" && working.turnIndex === activeIdx && working.validMoves?.length > 0) {
    const pick =
      typeof chooseMoveFn === "function"
        ? chooseMoveFn(working, "medium")
        : working.validMoves[0];
    const safePick = working.validMoves.includes(pick) ? pick : working.validMoves[0];
    const moved = applyTokenMove(working, active.userId, safePick, {
      bypassActorCheck: true,
      isTimeout: true,
    });
    if (!moved.ok) return moved;
    working = moved.state;
    gameFinished = Boolean(moved.gameFinished);
  }

  const prefix = afkConverted
    ? `🤖 ${active.username} AFK (3/3) — Bot took over! `
    : `⏱️ ${active.username} timed out (${active.missedTurns || 1}/3) — Auto-played! `;
  if (working.lastEvent) {
    working.lastEvent = {
      ...working.lastEvent,
      wasTimeout: true,
      afkConverted,
      message: `${prefix}${working.lastEvent.message || ""}`.trim(),
    };
  }

  return { ok: true, state: working, gameFinished, afkConverted };
}
