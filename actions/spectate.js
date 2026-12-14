"use server";

import { getDb } from "@/lib/mongodb";
import { getCurrentUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const CHEER_EMOJIS = new Set(["🔥", "👏", "👑", "🎉", "😱", "🎲"]);

export async function listPublicLiveMatchesAction() {
  const db = await getDb();
  const docs = await db
    .collection("matches")
    .find({ status: "active", isTestRoom: { $ne: true }, mode: { $in: ["online", "quick", "private"] } })
    .project({
      matchId: 1,
      mode: 1,
      variant: 1,
      roomCode: 1,
      tournamentId: 1,
      players: 1,
      turnCount: 1,
      startedAt: 1,
    })
    .sort({ updatedAt: -1 })
    .limit(20)
    .toArray();

  return docs.map((m) => ({
    matchId: m.matchId,
    mode: m.mode,
    variant: m.variant || "classic",
    isTournament: Boolean(m.tournamentId),
    turnCount: m.turnCount || 0,
    startedAt: m.startedAt ? new Date(m.startedAt).toISOString() : null,
    players: (m.players || []).map((p) => ({
      username: p.username,
      color: p.color,
      isBot: Boolean(p.isBot),
    })),
  }));
}

export async function fetchPublicSpectateMatchAction(matchId) {
  try {
    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId, isTestRoom: { $ne: true } },
      { projection: { matchId: 1, mode: 1, variant: 1, status: 1, gameState: 1, recentReactions: 1 } }
    );
    if (!doc || !doc.gameState) return { ok: false, error: "Match not available for spectating." };
    return {
      ok: true,
      state: doc.gameState,
      recentReactions: (doc.recentReactions || []).slice(-10),
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function sendSpectatorCheerAction(matchId, emoji) {
  try {
    const clean = CHEER_EMOJIS.has(emoji) ? emoji : "👏";
    const user = await getCurrentUser();
    const rlKey = `cheer:${user?.id || "guest"}:${matchId}`;
    const rl = checkRateLimit(rlKey, 8, 20_000);
    if (!rl.ok) return { ok: false, error: "Slow down!" };

    const reaction = {
      id: `ch_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      userId: user?.id || "spectator",
      username: `${user?.username || "Fan"} (Viewer)`,
      emoji: clean,
      timestamp: Date.now(),
    };

    const db = await getDb();
    await db.collection("matches").updateOne(
      { matchId, status: "active" },
      { $push: { recentReactions: { $each: [reaction], $slice: -15 } } }
    );
    return { ok: true, reaction };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
