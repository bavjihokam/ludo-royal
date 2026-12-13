// Immutable Game Event Timeline, Verifiable Dice Audit Logs & Anti-Cheat Detector
import crypto from "crypto";
import { getDb } from "./mongodb.js";

export async function recordGameEvent({
  matchId,
  seq,
  type,
  actorId = null,
  actorName = null,
  color = null,
  payload = {},
  snapshot = null,
}) {
  try {
    const db = await getDb();
    await db.collection("game_events").insertOne({
      matchId: String(matchId),
      seq: Number(seq) || 0,
      type: String(type),
      actorId: actorId ? String(actorId) : null,
      actorName: actorName ? String(actorName) : null,
      color: color || null,
      payload,
      snapshot,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("[recordGameEvent]", err.message);
  }
}

export async function recordDiceAudit({
  matchId,
  seq,
  playerId,
  userId,
  username,
  color,
  diceValue,
  rngSource = "crypto.randomInt",
  isTestRoom = false,
  setByAdminId = null,
  setByAdminUsername = null,
}) {
  try {
    const db = await getDb();
    const ts = Date.now();
    const rawMaterial = `${matchId}|${seq}|${userId}|${diceValue}|${rngSource}|${ts}`;
    const verificationHash = crypto.createHash("sha256").update(rawMaterial).digest("hex");

    await db.collection("dice_audit_logs").insertOne({
      matchId: String(matchId),
      seq: Number(seq) || 0,
      userId: String(userId),
      playerId: String(playerId || ""),
      username: String(username || ""),
      color: color || null,
      diceValue: Number(diceValue),
      rngSource,
      isTestRoom: Boolean(isTestRoom),
      setByAdminId: setByAdminId ? String(setByAdminId) : null,
      setByAdminUsername: setByAdminUsername ? String(setByAdminUsername) : null,
      verificationHash,
      createdAt: new Date(ts),
    });
  } catch (err) {
    console.error("[recordDiceAudit]", err.message);
  }
}

// Track suspicious rapid invalid actions and auto-flag into reported_players
const strikeMap = global._ludoRoyalAntiCheatStrikes || new Map();
global._ludoRoyalAntiCheatStrikes = strikeMap;

export async function recordSuspiciousAttempt({ userId, username, matchId, reason }) {
  const key = `${userId}:${matchId}`;
  const now = Date.now();
  const entry = strikeMap.get(key) || { count: 0, firstAt: now, flagged: false };
  if (now - entry.firstAt > 60_000) {
    entry.count = 0;
    entry.firstAt = now;
    entry.flagged = false;
  }
  entry.count += 1;
  strikeMap.set(key, entry);

  // If 4+ invalid/cheat attempts within 60 seconds, automatically log an anti-cheat report
  if (entry.count >= 4 && !entry.flagged) {
    entry.flagged = true;
    try {
      const db = await getDb();
      await db.collection("reported_players").insertOne({
        reporterId: "system_anticheat",
        reporterUsername: "Anti-Cheat Engine",
        reportedUserId: String(userId),
        reportedUsername: String(username || "Unknown"),
        matchId: String(matchId || ""),
        reason: `Auto-flagged suspicious activity (${entry.count} rejected actions/min): ${reason}`,
        source: "system_anticheat",
        status: "open",
        resolutionNote: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    } catch (err) {
      console.error("[AntiCheat Flag Error]", err.message);
    }
  }
}
