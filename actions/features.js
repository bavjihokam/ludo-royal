"use server";

// Server Actions for Daily Spin Wheel, Live Board Reactions, 1-Tap Rematch & Knockout Tournaments
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
import { requireAdminPermission, logAdminAudit } from "@/lib/admin-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSeatColors } from "@/lib/game-rules";
import { createInitialGameState } from "@/lib/game-engine";
import { executeDailySpin } from "@/lib/spin-service";
import {
  createTournament,
  fillBotsAndStartTournament,
  joinTournament,
  leaveTournament,
} from "@/lib/tournament-service";
import { sanitizeText } from "@/lib/validation";

const ALLOWED_REACTION_EMOJIS = new Set(["😂", "🔥", "👑", "👏", "🍅", "😱", "🎲", "❤️"]);

// 1. Daily Royal Spin Wheel
export async function spinRoyalWheelAction() {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`spin:${user.id}`, 5, 30_000);
    if (!rl.ok) return { ok: false, error: "Please wait a moment before spinning again." };

    const res = await executeDailySpin(user.id);
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
      revalidatePath("/profile");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}

// 2. Live Board Flying Emoji Reactions (Serverless Fallback)
export async function sendMatchReactionAction({ matchId, emoji, targetUsername = "" }) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`react:${user.id}`, 12, 15_000);
    if (!rl.ok) return { ok: false, error: "Slow down with reactions!" };

    if (!ALLOWED_REACTION_EMOJIS.has(String(emoji))) {
      return { ok: false, error: "Invalid reaction." };
    }

    const db = await getDb();
    const match = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!match) return { ok: false, error: "Match not found." };
    const isPart =
      (match.players || []).some((p) => String(p.userId) === String(user.id)) ||
      String(match.ownerUserId || "") === String(user.id);
    if (!isPart) return { ok: false, error: "Unauthorized." };

    const reaction = {
      id: `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      userId: String(user.id),
      username: user.username,
      emoji: String(emoji),
      targetUsername: sanitizeText(targetUsername, 24) || "",
      timestamp: Date.now(),
    };

    await db.collection("matches").updateOne(
      { matchId: String(matchId) },
      { $push: { recentReactions: { $each: [reaction], $slice: -12 } } }
    );

    return { ok: true, reaction };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// 3. 1-Tap Rematch (Works for AI, Local, Private & Online matches)
export async function requestRematchAction(oldMatchId) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const oldMatch = await db.collection("matches").findOne({ matchId: String(oldMatchId) });
    if (!oldMatch || !oldMatch.gameState) {
      return { ok: false, error: "Original match not found." };
    }

    const isParticipant =
      (oldMatch.players || []).some((p) => String(p.userId) === String(user.id)) ||
      String(oldMatch.ownerUserId || "") === String(user.id);
    if (!isParticipant) return { ok: false, error: "Unauthorized." };

    // If another player already created the rematch, join that exact rematch!
    if (oldMatch.rematchMatchId) {
      return { ok: true, matchId: oldMatch.rematchMatchId, joinedExisting: true };
    }

    const mode = oldMatch.mode === "test" ? "ai" : oldMatch.mode || "ai";
    const variant = oldMatch.variant || oldMatch.gameState.variant || "classic";
    const prefix = mode === "local" ? "loc" : mode === "ai" ? "ai" : "rmt";
    const newMatchId = `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

    const colors = getSeatColors(oldMatch.players.length);
    const players = oldMatch.players.map((p, idx) => ({
      userId: String(p.userId),
      playerId: p.playerId,
      username: p.username,
      avatar: p.avatar || "crown",
      color: p.color || colors[idx],
      isBot: Boolean(p.isBot),
      aiDifficulty:
        oldMatch.gameState.players?.[idx]?.aiDifficulty || (p.isBot ? "medium" : null),
    }));

    const gameState = createInitialGameState(players, {
      matchId: newMatchId,
      mode,
      variant,
      turnTimeoutMs: ["online", "private", "quick"].includes(mode) ? 30000 : 0,
    });

    const now = new Date();
    await db.collection("matches").insertOne({
      matchId: newMatchId,
      roomCode: oldMatch.roomCode || null,
      mode,
      variant: gameState.variant,
      ownerUserId: oldMatch.ownerUserId || null,
      status: "active",
      players: gameState.players.map((p) => ({
        userId: p.userId,
        playerId: p.playerId,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        isBot: Boolean(p.isBot),
      })),
      gameState,
      winnerId: null,
      rankings: [],
      turnCount: 0,
      statsRecorded: false,
      rematchOf: String(oldMatchId),
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection("matches").updateOne(
      { matchId: String(oldMatchId) },
      { $set: { rematchMatchId: newMatchId, updatedAt: now } }
    );

    // Notify live Socket.IO room if running on custom Node server
    if (global._ludoRoyalIO) {
      global._ludoRoyalIO.to(`match:${String(oldMatchId)}`).emit("match:rematch_ready", {
        oldMatchId: String(oldMatchId),
        newMatchId,
        requestedBy: user.username,
      });
    }

    return { ok: true, matchId: newMatchId, joinedExisting: false };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// 4. Player Tournament Actions
export async function joinTournamentAction(tournamentId) {
  try {
    const user = await requireUser();
    const res = await joinTournament({ tournamentId, user });
    if (res.ok) {
      revalidatePath("/tournaments");
      revalidatePath("/wallet");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}

export async function leaveTournamentAction(tournamentId) {
  try {
    const user = await requireUser();
    const res = await leaveTournament({ tournamentId, userId: user.id });
    if (res.ok) {
      revalidatePath("/tournaments");
      revalidatePath("/wallet");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function startTournamentWithBotsAction(tournamentId) {
  try {
    const user = await requireUser();
    const res = await fillBotsAndStartTournament({ tournamentId, userId: user.id });
    if (res.ok) {
      revalidatePath("/tournaments");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// 5. Admin Tournament Actions (RBAC + Immutable Audit Log)
export async function adminCreateTournamentAction(formData) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const title = String(formData.get("title") || "").trim();
    const maxPlayers = Number(formData.get("maxPlayers") || 4);
    const variant = String(formData.get("variant") || "rush");
    const entryCoins = Number(formData.get("entryCoins") || 0);
    const prizeCoins = Number(formData.get("prizeCoins") || 500);

    const res = await createTournament({
      title,
      maxPlayers,
      variant,
      entryCoins,
      prizeCoins,
      createdBy: admin.username,
    });

    if (res.ok) {
      await logAdminAudit({
        admin,
        action: "TOURNAMENT_CREATED",
        targetType: "tournament",
        targetId: res.tournament.tournamentId,
        metadata: { title: res.tournament.title, maxPlayers, variant, entryCoins, prizeCoins },
      });
      revalidatePath("/admin/tournaments");
      revalidatePath("/tournaments");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function adminCancelTournamentAction(tournamentId) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const db = await getDb();
    await db.collection("tournaments").updateOne(
      { tournamentId: String(tournamentId) },
      { $set: { status: "cancelled", updatedAt: new Date() } }
    );
    await logAdminAudit({
      admin,
      action: "TOURNAMENT_CANCELLED",
      targetType: "tournament",
      targetId: String(tournamentId),
      metadata: {},
    });
    revalidatePath("/admin/tournaments");
    revalidatePath("/tournaments");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
