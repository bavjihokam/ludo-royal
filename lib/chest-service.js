// Win-Streak Royal Mystery Chests Service (JavaScript Only)
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";

function chestTierForIndex(chestIndex) {
  // Chest #0 = Free Welcome Starter Bronze Chest
  // Every 3rd chest (3, 6, 9...) = Gold Royal Chest
  // Even chests (2, 4, 8...) = Silver Chest
  if (chestIndex === 0) {
    return { tier: "bronze", name: "Starter Bronze Chest", emoji: "🧰", min: 200, max: 400 };
  }
  if (chestIndex % 3 === 0) {
    return { tier: "gold", name: "Royal Gold Chest", emoji: "👑", min: 1000, max: 2000 };
  }
  if (chestIndex % 2 === 0) {
    return { tier: "silver", name: "Imperial Silver Chest", emoji: "💎", min: 500, max: 900 };
  }
  return { tier: "bronze", name: "Warrior Bronze Chest", emoji: "🧰", min: 250, max: 480 };
}

export async function getMysteryChestStatus(userId) {
  const db = await getDb();
  const userDoc = ObjectId.isValid(userId)
    ? await db.collection("users").findOne({ _id: new ObjectId(userId) }, { projection: { stats: 1 } })
    : null;
  const totalWins = Number(userDoc?.stats?.wins || 0);

  // 1 starter chest + 1 chest every 3 wins
  const totalEarned = 1 + Math.floor(totalWins / 3);
  const claims = await db
    .collection("chest_claims")
    .find({ userId: String(userId) })
    .sort({ chestIndex: -1 })
    .toArray();
  const openedCount = claims.length;
  const availableCount = Math.max(0, totalEarned - openedCount);
  const nextChest = chestTierForIndex(openedCount);
  const winsTowardNext = totalWins % 3;

  return {
    totalWins,
    openedCount,
    availableCount,
    winsTowardNext,
    winsNeeded: 3 - winsTowardNext,
    nextChest,
    recentDrops: claims.slice(0, 6).map((c) => ({
      chestIndex: c.chestIndex,
      tier: c.tier,
      name: c.name,
      coins: c.coins,
      openedAt: c.openedAt ? new Date(c.openedAt).toISOString() : null,
    })),
  };
}

export async function openNextMysteryChest(userId) {
  const status = await getMysteryChestStatus(userId);
  if (status.availableCount <= 0) {
    return {
      ok: false,
      error: `Win ${status.winsNeeded} more match${status.winsNeeded > 1 ? "es" : ""} to unlock your next Mystery Chest!`,
    };
  }

  const db = await getDb();
  const chestIndex = status.openedCount;
  const def = chestTierForIndex(chestIndex);
  const coins = crypto.randomInt(def.min, def.max + 1);
  // Round to nearest 10 for crisp display
  const cleanCoins = Math.round(coins / 10) * 10;

  try {
    await db.collection("chest_claims").insertOne({
      userId: String(userId),
      chestIndex,
      tier: def.tier,
      name: def.name,
      coins: cleanCoins,
      openedAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: false, error: "Chest already opened! Refreshing..." };
    }
    throw err;
  }

  await creditGameCoins({
    userId: String(userId),
    type: "mystery_chest",
    amount: cleanCoins,
    referenceId: `chest_${chestIndex}`,
    description: `${def.name} Opened!`,
  });

  return {
    ok: true,
    chestIndex,
    tier: def.tier,
    name: def.name,
    emoji: def.emoji,
    coins: cleanCoins,
    message: `${def.emoji} Opened ${def.name} — Won +${cleanCoins} Royal Coins!`,
  };
}
