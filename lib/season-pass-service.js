// Royal Season Pass Service (15-Tier Free + VIP Track — JavaScript Only)
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";

export const ACTIVE_SEASON = {
  seasonId: "S1_ROYAL_CROWN",
  title: "Season 1: Royal Crown",
  subtitle: "Play matches & daily missions to climb 15 Royal Tiers!",
  xpPerTier: 100,
  maxTier: 15,
};

export const SEASON_TIERS = [
  { tier: 1, free: { type: "coins", amount: 150, label: "150 Coins" }, vip: { type: "coins", amount: 400, label: "400 Coins" } },
  { tier: 2, free: { type: "coins", amount: 200, label: "200 Coins" }, vip: { type: "coins", amount: 500, label: "500 Coins" } },
  { tier: 3, free: { type: "coins", amount: 250, label: "250 Coins" }, vip: { type: "coins", amount: 650, label: "650 Coins" } },
  { tier: 4, free: { type: "coins", amount: 300, label: "300 Coins" }, vip: { type: "coins", amount: 750, label: "750 Coins" } },
  { tier: 5, free: { type: "coins", amount: 400, label: "400 Coins" }, vip: { type: "coins", amount: 1000, label: "1,000 Coins" } },
  { tier: 6, free: { type: "coins", amount: 350, label: "350 Coins" }, vip: { type: "coins", amount: 900, label: "900 Coins" } },
  { tier: 7, free: { type: "coins", amount: 400, label: "400 Coins" }, vip: { type: "coins", amount: 1100, label: "1,100 Coins" } },
  { tier: 8, free: { type: "coins", amount: 500, label: "500 Coins" }, vip: { type: "coins", amount: 1300, label: "1,300 Coins" } },
  { tier: 9, free: { type: "coins", amount: 500, label: "500 Coins" }, vip: { type: "coins", amount: 1400, label: "1,400 Coins" } },
  { tier: 10, free: { type: "coins", amount: 750, label: "750 Coins" }, vip: { type: "coins", amount: 2000, label: "2,000 Coins" } },
  { tier: 11, free: { type: "coins", amount: 600, label: "600 Coins" }, vip: { type: "coins", amount: 1600, label: "1,600 Coins" } },
  { tier: 12, free: { type: "coins", amount: 700, label: "700 Coins" }, vip: { type: "coins", amount: 1800, label: "1,800 Coins" } },
  { tier: 13, free: { type: "coins", amount: 800, label: "800 Coins" }, vip: { type: "coins", amount: 2100, label: "2,100 Coins" } },
  { tier: 14, free: { type: "coins", amount: 900, label: "900 Coins" }, vip: { type: "coins", amount: 2400, label: "2,400 Coins" } },
  { tier: 15, free: { type: "coins", amount: 1500, label: "1,500 Grand Coins" }, vip: { type: "coins", amount: 5000, label: "5,000 VIP Crown Coins" } },
];

export function computeSeasonTier(seasonXp = 0) {
  const xp = Math.max(0, Number(seasonXp || 0));
  const unlockedTier = Math.min(ACTIVE_SEASON.maxTier, Math.floor(xp / ACTIVE_SEASON.xpPerTier) + 1);
  const currentTierXp = xp % ACTIVE_SEASON.xpPerTier;
  return {
    seasonXp: xp,
    unlockedTier,
    currentTierXp,
    xpPerTier: ACTIVE_SEASON.xpPerTier,
  };
}

export async function getSeasonPassStatus(userId) {
  const db = await getDb();
  const userDoc = ObjectId.isValid(userId)
    ? await db
        .collection("users")
        .findOne({ _id: new ObjectId(userId) }, { projection: { seasonXp: 1, xp: 1, isVip: 1, vipUntil: 1 } })
    : null;

  // Fallback to total xp if seasonXp not started yet so existing players feel rewarded right away!
  const effectiveXp = Number(userDoc?.seasonXp ?? Math.min(400, userDoc?.xp || 0));
  const progress = computeSeasonTier(effectiveXp);
  const isVip = Boolean(
    userDoc?.isVip && (!userDoc.vipUntil || new Date(userDoc.vipUntil).getTime() > Date.now())
  );

  const claims = await db
    .collection("season_pass_claims")
    .find({ userId: String(userId), seasonId: ACTIVE_SEASON.seasonId })
    .toArray();
  const claimedSet = new Set(claims.map((c) => `${c.tier}:${c.track}`));

  return {
    season: ACTIVE_SEASON,
    isVip,
    ...progress,
    tiers: SEASON_TIERS.map((t) => ({
      ...t,
      unlocked: progress.unlockedTier >= t.tier,
      freeClaimed: claimedSet.has(`${t.tier}:free`),
      vipClaimed: claimedSet.has(`${t.tier}:vip`),
    })),
  };
}

export async function claimSeasonTierReward({ userId, tier, track }) {
  const cleanTier = Number(tier);
  const cleanTrack = track === "vip" ? "vip" : "free";
  const tierDef = SEASON_TIERS.find((t) => t.tier === cleanTier);
  if (!tierDef) return { ok: false, error: "Invalid tier." };

  const status = await getSeasonPassStatus(userId);
  if (status.unlockedTier < cleanTier) {
    return { ok: false, error: `Reach Tier ${cleanTier} first by playing matches!` };
  }
  if (cleanTrack === "vip" && !status.isVip) {
    return { ok: false, error: "VIP Pass required to claim VIP Track rewards! Unlock VIP in Store." };
  }

  const db = await getDb();
  const claimKey = `${ACTIVE_SEASON.seasonId}:${cleanTier}:${cleanTrack}`;
  const existing = await db.collection("season_pass_claims").findOne({
    userId: String(userId),
    claimKey,
  });
  if (existing) {
    return { ok: false, error: "Reward already claimed." };
  }

  const reward = tierDef[cleanTrack];
  await db.collection("season_pass_claims").insertOne({
    userId: String(userId),
    seasonId: ACTIVE_SEASON.seasonId,
    tier: cleanTier,
    track: cleanTrack,
    claimKey,
    amount: reward.amount,
    claimedAt: new Date(),
  });

  await creditGameCoins({
    userId: String(userId),
    type: "season_pass",
    amount: reward.amount,
    referenceId: claimKey,
    description: `Season Pass Tier ${cleanTier} (${cleanTrack.toUpperCase()})`,
  });

  return {
    ok: true,
    amount: reward.amount,
    message: `👑 Claimed Tier ${cleanTier} ${cleanTrack.toUpperCase()} reward: +${reward.amount} Royal Coins!`,
  };
}
