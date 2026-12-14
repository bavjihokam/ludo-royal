// MODULE 1A: ISOLATED GAME WALLET (Free Demo Coins Only — Strictly Separate from UPI Payment Wallet)
// Rules:
// - Non-transferable demo coins (no P2P transfers)
// - No cash withdrawals
// - No real-money wagering
// - UPI payments NEVER credit this wallet
import { getDb } from "./mongodb.js";
import { ensureDefaultPlatformData } from "./seed-defaults.js";

const ALLOWED_GAME_WALLET_TYPES = new Set([
  "welcome_bonus",
  "daily_reward",
  "daily_spin",
  "achievement",
  "promo",
  "promo_code",
  "season_pass",
  "mystery_chest",
  "referral",
  "match_entry",
  "match_win",
  "tournament_entry",
  "tournament_refund",
  "tournament_win",
  "coin_pack_purchase",
]);

export async function getOrCreateGameWallet(userId) {
  await ensureDefaultPlatformData();
  const db = await getDb();
  const uid = String(userId);
  const wallets = db.collection("wallets");

  let wallet = await wallets.findOne({ userId: uid });
  if (!wallet) {
    const welcomeReward = await db.collection("rewards").findOne({ rewardKey: "welcome_bonus" });
    const startCoins = welcomeReward?.active !== false ? Number(welcomeReward?.coins || 1000) : 0;
    const now = new Date();

    try {
      await wallets.insertOne({
        userId: uid,
        currency: "DEMO_COINS",
        balance: startCoins,
        totalEarned: startCoins,
        totalSpent: 0,
        transferable: false,
        withdrawable: false,
        createdAt: now,
        updatedAt: now,
      });

      if (startCoins > 0) {
        await db.collection("wallet_transactions").insertOne({
          userId: uid,
          type: "welcome_bonus",
          amount: startCoins,
          balanceAfter: startCoins,
          referenceId: "welcome_bonus",
          description: "Royal Welcome Bonus (Free Demo Coins)",
          createdAt: now,
        });
        await db
          .collection("reward_claims")
          .updateOne(
            { userId: uid, claimKey: "welcome_bonus" },
            {
              $setOnInsert: {
                userId: uid,
                claimKey: "welcome_bonus",
                rewardKey: "welcome_bonus",
                type: "welcome",
                title: "Royal Welcome Bonus",
                coins: startCoins,
                claimedAt: now,
              },
            },
            { upsert: true }
          );
      }
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
    wallet = await wallets.findOne({ userId: uid });
  }

  return sanitizeWallet(wallet);
}

export async function creditGameCoins({ userId, type, amount, referenceId = "", description = "" }) {
  if (!ALLOWED_GAME_WALLET_TYPES.has(type)) {
    throw new Error(`Invalid Game Wallet transaction type: ${type}`);
  }
  const coins = Math.floor(Number(amount));
  if (!Number.isFinite(coins) || coins <= 0) {
    throw new Error("Credit amount must be a positive integer.");
  }

  await getOrCreateGameWallet(userId);
  const db = await getDb();
  const uid = String(userId);
  const now = new Date();

  const updated = await db.collection("wallets").findOneAndUpdate(
    { userId: uid },
    {
      $inc: { balance: coins, totalEarned: coins },
      $set: { updatedAt: now },
    },
    { returnDocument: "after" }
  );

  await db.collection("wallet_transactions").insertOne({
    userId: uid,
    type,
    amount: coins,
    balanceAfter: updated.balance,
    referenceId: String(referenceId || ""),
    description: String(description || type),
    createdAt: now,
  });

  return sanitizeWallet(updated);
}

export async function debitGameCoins({ userId, type = "match_entry", amount, referenceId = "", description = "" }) {
  if (!["match_entry", "tournament_entry", "store_purchase", "coin_pack_refund"].includes(type)) {
    throw new Error("Royal Coins can only be used for matches, tournaments, or in-game store purchases.");
  }
  const coins = Math.floor(Number(amount));
  if (!Number.isFinite(coins) || coins <= 0) return { ok: true };

  await getOrCreateGameWallet(userId);
  const db = await getDb();
  const uid = String(userId);
  const now = new Date();

  const updated = await db.collection("wallets").findOneAndUpdate(
    { userId: uid, balance: { $gte: coins } },
    {
      $inc: { balance: -coins, totalSpent: coins },
      $set: { updatedAt: now },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    return { ok: false, error: "Not enough free demo coins. Claim your Daily Reward to top up!" };
  }

  await db.collection("wallet_transactions").insertOne({
    userId: uid,
    type,
    amount: -coins,
    balanceAfter: updated.balance,
    referenceId: String(referenceId || ""),
    description: String(description || "Match participation demo coins"),
    createdAt: now,
  });

  return { ok: true, wallet: sanitizeWallet(updated) };
}

export async function getGameWalletHistory(userId, limit = 40) {
  const db = await getDb();
  const docs = await db
    .collection("wallet_transactions")
    .find({ userId: String(userId) })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((d) => ({
    id: String(d._id),
    type: d.type,
    amount: d.amount,
    balanceAfter: d.balanceAfter,
    referenceId: d.referenceId || "",
    description: d.description || "",
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  }));
}

export function sanitizeWallet(doc) {
  if (!doc) return null;
  return {
    userId: doc.userId,
    currency: "DEMO_COINS",
    balance: doc.balance || 0,
    totalEarned: doc.totalEarned || 0,
    totalSpent: doc.totalSpent || 0,
    transferable: false,
    withdrawable: false,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}
