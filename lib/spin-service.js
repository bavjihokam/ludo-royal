// Daily Royal Spin Wheel — Server-Validated Crypto RNG + Duplicate-Claim Guard
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";
import { computeUnlockedBadges, getLevelProgress } from "./progression.js";

export const SPIN_SEGMENTS = [
  { id: 0, label: "50 Coins", coins: 50, xp: 10, color: "#1E3A8A", weight: 24 },
  { id: 1, label: "100 Coins", coins: 100, xp: 15, color: "#0F766E", weight: 22 },
  { id: 2, label: "75 + 40 XP", coins: 75, xp: 40, color: "#6D28D9", weight: 16 },
  { id: 3, label: "150 Coins", coins: 150, xp: 20, color: "#B45309", weight: 15 },
  { id: 4, label: "200 Coins", coins: 200, xp: 25, color: "#991B1B", weight: 10 },
  { id: 5, label: "250 Coins", coins: 250, xp: 30, color: "#15803D", weight: 7 },
  { id: 6, label: "500 Coins", coins: 500, xp: 50, color: "#A21CAF", weight: 4 },
  { id: 7, label: "1000 JACKPOT", coins: 1000, xp: 100, color: "#D97706", weight: 2 },
];

export function getUtcDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function pickWeightedSegment() {
  const totalWeight = SPIN_SEGMENTS.reduce((sum, s) => sum + s.weight, 0);
  const roll = crypto.randomInt(0, totalWeight);
  let acc = 0;
  for (const seg of SPIN_SEGMENTS) {
    acc += seg.weight;
    if (roll < acc) return seg;
  }
  return SPIN_SEGMENTS[0];
}

export async function getSpinStatusForUser(userId) {
  const db = await getDb();
  const dateKey = getUtcDateKey();
  const [todayDoc, history] = await Promise.all([
    db.collection("spin_history").findOne({ userId: String(userId), dateKey }),
    db
      .collection("spin_history")
      .find({ userId: String(userId) })
      .sort({ spunAt: -1 })
      .limit(8)
      .toArray(),
  ]);

  return {
    dateKey,
    canSpinToday: !todayDoc,
    todayReward: todayDoc
      ? {
          segmentId: todayDoc.segmentId,
          label: todayDoc.label,
          coins: todayDoc.coins,
          xp: todayDoc.xp,
        }
      : null,
    segments: SPIN_SEGMENTS,
    history: history.map((h) => ({
      id: String(h._id),
      dateKey: h.dateKey,
      label: h.label,
      coins: h.coins,
      xp: h.xp,
      spunAt: h.spunAt ? new Date(h.spunAt).toISOString() : null,
    })),
  };
}

export async function executeDailySpin(userId) {
  const db = await getDb();
  const uid = String(userId);
  const dateKey = getUtcDateKey();
  const segment = pickWeightedSegment();
  const now = new Date();

  try {
    await db.collection("spin_history").insertOne({
      userId: uid,
      dateKey,
      segmentId: segment.id,
      label: segment.label,
      coins: segment.coins,
      xp: segment.xp,
      rngSource: "crypto.randomInt",
      spunAt: now,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return { ok: false, error: "You already spun the Royal Wheel today! Come back tomorrow." };
    }
    throw err;
  }

  // Credit free demo coins to isolated Game Wallet
  let balance = null;
  try {
    const w = await creditGameCoins({
      userId: uid,
      type: "daily_spin",
      amount: segment.coins,
      referenceId: `spin_${dateKey}`,
      description: `Daily Royal Spin Wheel (${segment.label})`,
    });
    balance = w?.balance ?? null;
  } catch {
    // Non-blocking
  }

  // Credit XP & unlock Lucky Spinner badge
  let levelInfo = null;
  if (ObjectId.isValid(uid)) {
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(uid) });
    if (userDoc) {
      const nextXp = (userDoc.xp || 0) + segment.xp;
      levelInfo = getLevelProgress(nextXp);
      const nextBadges = computeUnlockedBadges({
        stats: userDoc.stats || {},
        existingBadges: userDoc.badges || [],
        extras: { spunWheel: true },
      });
      await db.collection("users").updateOne(
        { _id: new ObjectId(uid) },
        {
          $set: {
            xp: nextXp,
            level: levelInfo.level,
            badges: nextBadges,
            updatedAt: now,
          },
        }
      );
    }
  }

  return {
    ok: true,
    segment,
    balance,
    levelInfo,
  };
}
