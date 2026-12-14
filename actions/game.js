"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { getDb } from "@/lib/mongodb";
import { getCurrentUser, requireSessionFast, requireUser } from "@/lib/auth";
import { getSeatColors } from "@/lib/game-rules";
import {
  applyTokenMove,
  applyTurnTimeout,
  createInitialGameState,
  getActivePlayer,
  rollDiceForState,
} from "@/lib/game-engine";
import { chooseAIMove } from "@/lib/ai-player";
import { recordCompletedMatch } from "@/lib/leaderboard-service";
import { recordDiceAudit, recordGameEvent } from "@/lib/game-audit";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/validation";

function newMatchId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

export async function createAIMatchAction({ botCount = 1, difficulty = "medium", variant = "classic" } = {}) {
  try {
    const user = await requireUser();
    const cleanVariant = ["classic", "rush", "team2v2", "magic"].includes(String(variant)) ? String(variant) : "classic";
    const count = cleanVariant === "team2v2" ? 3 : Math.min(3, Math.max(1, Number(botCount) || 1));
    const diff = ["easy", "medium", "hard"].includes(String(difficulty).toLowerCase())
      ? String(difficulty).toLowerCase()
      : "medium";

    const totalPlayers = count + 1;
    const colors = getSeatColors(totalPlayers);
    const botNames = ["Baron Byte", "Countess Nova", "Duke Apex"];
    const botAvatars = ["knight", "dragon", "lion"];

    const players = [
      {
        userId: user.id,
        playerId: user.playerId,
        username: user.username,
        avatar: user.avatar,
        color: colors[0],
        isBot: false,
      },
    ];

    for (let i = 0; i < count; i++) {
      players.push({
        userId: `ai_${diff}_${i + 1}_${crypto.randomBytes(2).toString("hex")}`,
        playerId: `AI-${diff.slice(0, 3).toUpperCase()}${i + 1}`,
        username: `${botNames[i]} (${diff.toUpperCase()})`,
        avatar: botAvatars[i],
        color: colors[i + 1],
        isBot: true,
        aiDifficulty: diff,
      });
    }

    const matchId = newMatchId("ai");
    const gameState = createInitialGameState(players, {
      matchId,
      mode: "ai",
      variant: cleanVariant,
      turnTimeoutMs: 0,
    });

    const db = await getDb();
    const now = new Date();
    await db.collection("matches").insertOne({
      matchId,
      roomCode: null,
      mode: "ai",
      variant: gameState.variant,
      status: "active",
      players: gameState.players.map((p) => ({
        userId: p.userId,
        playerId: p.playerId,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        isBot: p.isBot,
      })),
      gameState,
      winnerId: null,
      rankings: [],
      turnCount: 0,
      statsRecorded: false,
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return { ok: true, matchId };
  } catch (err) {
    return {
      ok: false,
      error: err.message === "AUTH_REQUIRED" ? "Please sign in or continue as guest first." : err.message,
    };
  }
}

export async function createLocalMatchAction({ playerNames = ["Player 1", "Player 2"], variant = "classic" } = {}) {
  try {
    const user = await requireUser();
    const cleanVariant = ["classic", "rush", "team2v2", "magic"].includes(String(variant)) ? String(variant) : "classic";
    const rawNames = Array.isArray(playerNames) ? playerNames : ["Player 1", "Player 2"];
    const targetNames =
      cleanVariant === "team2v2"
        ? [rawNames[0] || "Player 1", rawNames[1] || "Player 2", rawNames[2] || "Player 3", rawNames[3] || "Player 4"]
        : rawNames;
    const cleanNames = targetNames
      .slice(0, 4)
      .map((n, i) => sanitizeText(String(n || ""), 18) || `Player ${i + 1}`);

    if (cleanNames.length < 2) {
      return { ok: false, error: "At least 2 local players are required." };
    }

    const colors = getSeatColors(cleanNames.length);
    const avatars = ["crown", "lion", "tiger", "eagle"];

    const players = cleanNames.map((name, idx) => ({
      // Seat 0 belongs to the logged-in host; other seats are local pass-and-play slots controlled on this device
      userId: idx === 0 ? user.id : `local_${idx}_${user.id}`,
      playerId: idx === 0 ? user.playerId : `LOCAL-${idx + 1}`,
      username: name,
      avatar: idx === 0 ? user.avatar : avatars[idx % avatars.length],
      color: colors[idx],
      isBot: false,
    }));

    const matchId = newMatchId("loc");
    const gameState = createInitialGameState(players, {
      matchId,
      mode: "local",
      variant: cleanVariant,
      turnTimeoutMs: 0,
    });

    const db = await getDb();
    const now = new Date();
    await db.collection("matches").insertOne({
      matchId,
      roomCode: null,
      mode: "local",
      variant: gameState.variant,
      status: "active",
      ownerUserId: user.id,
      players: gameState.players.map((p) => ({
        userId: p.userId,
        playerId: p.playerId,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        isBot: false,
      })),
      gameState,
      winnerId: null,
      rankings: [],
      turnCount: 0,
      statsRecorded: false,
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return { ok: true, matchId };
  } catch (err) {
    return {
      ok: false,
      error: err.message === "AUTH_REQUIRED" ? "Please sign in or continue as guest first." : err.message,
    };
  }
}

export async function rollDiceServerAction(matchId) {
  try {
    const user = await requireSessionFast();
    const rl = checkRateLimit(`sa_roll:${user.id}`, 45, 30_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Rate limit hit." };

    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId },
      { projection: { gameState: 1, players: 1, mode: 1, ownerUserId: 1, isTestRoom: 1 } }
    );
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };

    const isLocal = doc.mode === "local" && (doc.ownerUserId === user.id || doc.players[0]?.userId === user.id);
    const isParticipant = doc.players.some((p) => String(p.userId) === user.id);
    if (!isParticipant && !isLocal) return { ok: false, error: "Unauthorized." };

    const activeBefore = getActivePlayer(doc.gameState);
    const res = rollDiceForState(doc.gameState, user.id, { bypassActorCheck: isLocal || doc.isTestRoom });
    if (!res.ok) return res;

    await db.collection("matches").updateOne(
      { matchId },
      { $set: { gameState: res.state, turnCount: res.state.turnNumber, updatedAt: new Date() } }
    );
    if (activeBefore) {
      after(async () => {
        try {
          await Promise.all([
            recordDiceAudit({
              matchId,
              seq: res.state.moveSeq,
              userId: activeBefore.userId,
              playerId: activeBefore.playerId,
              username: activeBefore.username,
              color: activeBefore.color,
              diceValue: res.diceValue,
              rngSource: res.rngSource || "crypto.randomInt",
              isTestRoom: Boolean(doc.isTestRoom),
              setByAdminId: res.setByAdminId,
              setByAdminUsername: res.setByAdminUsername,
            }),
            recordGameEvent({
              matchId,
              seq: res.state.moveSeq,
              type: res.state.lastEvent?.type || "DICE_ROLLED",
              actorId: activeBefore.userId,
              actorName: activeBefore.username,
              color: activeBefore.color,
              payload: { diceValue: res.diceValue, rngSource: res.rngSource, message: res.state.lastEvent?.message },
              snapshot: res.state,
            }),
          ]);
        } catch {
          // Non-blocking audit log
        }
      });
    }
    return { ok: true, state: res.state, diceValue: res.diceValue, autoPassed: res.autoPassed };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function moveTokenServerAction(matchId, tokenIndex) {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId },
      { projection: { gameState: 1, players: 1, mode: 1, ownerUserId: 1, isTestRoom: 1, roomCode: 1 } }
    );
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };

    const isLocal = doc.mode === "local" && (doc.ownerUserId === user.id || doc.players[0]?.userId === user.id);
    const isParticipant = doc.players.some((p) => String(p.userId) === user.id);
    if (!isParticipant && !isLocal) return { ok: false, error: "Unauthorized." };

    const activeBefore = getActivePlayer(doc.gameState);
    const res = applyTokenMove(doc.gameState, user.id, tokenIndex, { bypassActorCheck: isLocal || doc.isTestRoom });
    if (!res.ok) return res;

    await db.collection("matches").updateOne(
      { matchId },
      {
        $set: {
          status: res.state.status,
          gameState: res.state,
          winnerId: res.state.winnerId || null,
          rankings: res.state.rankings || [],
          turnCount: res.state.turnNumber,
          updatedAt: new Date(),
        },
      }
    );

    if (activeBefore) {
      after(async () => {
        try {
          await recordGameEvent({
            matchId,
            seq: res.state.moveSeq,
            type: res.state.lastEvent?.type || "TOKEN_MOVED",
            actorId: activeBefore.userId,
            actorName: activeBefore.username,
            color: activeBefore.color,
            payload: { tokenIndex, captured: res.captured || [], reachedHome: res.reachedHome, message: res.state.lastEvent?.message },
            snapshot: res.state,
          });
        } catch {
          // Non-blocking audit log
        }
      });
    }

    if (res.gameFinished) {
      await recordCompletedMatch(res.state, { roomCode: doc.roomCode });
      revalidatePath("/leaderboard");
      revalidatePath("/history");
      revalidatePath("/profile");
    }

    return { ok: true, state: res.state, gameFinished: res.gameFinished };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function runBotStepServerAction(matchId) {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId },
      { projection: { gameState: 1, players: 1, roomCode: 1 } }
    );
    if (!doc || !doc.gameState || doc.gameState.status !== "active") {
      return { ok: false, error: "Match not active." };
    }

    const isParticipant = doc.players.some((p) => String(p.userId) === user.id);
    if (!isParticipant) return { ok: false, error: "Unauthorized." };

    const active = getActivePlayer(doc.gameState);
    if (!active || !active.isBot) {
      return { ok: true, state: doc.gameState, skipped: true };
    }

    let nextState = doc.gameState;
    let gameFinished = false;

    if (nextState.phase === "ROLL") {
      const rolled = rollDiceForState(nextState, active.userId);
      if (!rolled.ok) return rolled;
      nextState = rolled.state;
    } else if (nextState.phase === "MOVE") {
      const pick = chooseAIMove(nextState, active.aiDifficulty || "medium");
      if (pick === null || pick === undefined) return { ok: false, error: "No legal AI move." };
      const moved = applyTokenMove(nextState, active.userId, pick);
      if (!moved.ok) return moved;
      nextState = moved.state;
      gameFinished = moved.gameFinished;
    }

    await db.collection("matches").updateOne(
      { matchId },
      {
        $set: {
          status: nextState.status,
          gameState: nextState,
          winnerId: nextState.winnerId || null,
          rankings: nextState.rankings || [],
          turnCount: nextState.turnNumber,
          updatedAt: new Date(),
        },
      }
    );

    if (gameFinished) {
      await recordCompletedMatch(nextState, { roomCode: doc.roomCode });
      revalidatePath("/leaderboard");
      revalidatePath("/history");
      revalidatePath("/profile");
    }

    return { ok: true, state: nextState, gameFinished };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function enforceTurnTimeoutAction(matchId) {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId },
      { projection: { gameState: 1, players: 1, roomCode: 1 } }
    );
    if (!doc || !doc.gameState || doc.gameState.status !== "active") {
      return { ok: false, error: "Match not active." };
    }
    const isParticipant = doc.players.some((p) => String(p.userId) === user.id);
    if (!isParticipant) return { ok: false, error: "Unauthorized." };

    const res = applyTurnTimeout(doc.gameState, chooseAIMove);
    if (!res.ok) return res;

    // Atomic sequence check prevents concurrent double-timeout from multiple clients
    const upd = await db.collection("matches").updateOne(
      { matchId, "gameState.moveSeq": doc.gameState.moveSeq },
      {
        $set: {
          status: res.state.status,
          gameState: res.state,
          winnerId: res.state.winnerId || null,
          rankings: res.state.rankings || [],
          turnCount: res.state.turnNumber,
          updatedAt: new Date(),
        },
      }
    );

    if (upd.modifiedCount === 0) {
      const latest = await db.collection("matches").findOne(
        { matchId },
        { projection: { gameState: 1 } }
      );
      return { ok: true, state: latest?.gameState || res.state, raceSkipped: true };
    }

    if (res.gameFinished) {
      await recordCompletedMatch(res.state, { roomCode: doc.roomCode });
      revalidatePath("/leaderboard");
      revalidatePath("/history");
      revalidatePath("/profile");
    }

    return { ok: true, state: res.state, gameFinished: res.gameFinished, afkConverted: res.afkConverted };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function submitReportAction({ matchId, reportedUsername, reason }) {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Please log in to submit a report." };

    const rl = checkRateLimit(`report:${user.id}`, 5, 300_000);
    if (!rl.ok) return { ok: false, error: "Too many reports submitted recently." };

    const cleanReason = sanitizeText(reason, 300);
    if (cleanReason.length < 5) {
      return { ok: false, error: "Please provide a brief description (at least 5 characters)." };
    }

    const db = await getDb();
    const reportDoc = {
      reporterId: user.id,
      reporterUsername: user.username,
      matchId: sanitizeText(matchId || "", 60) || null,
      reportedUsername: sanitizeText(reportedUsername || "", 30) || null,
      reason: cleanReason,
      source: "player",
      status: "open",
      resolutionNote: "",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.collection("reported_players").insertOne(reportDoc);
    await db.collection("reports").insertOne({ ...reportDoc });

    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
