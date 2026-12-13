// MODULE 2: Daily Rewards, 7-Day Streak Calendar, Achievements & Referral Rewards
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { ensureDefaultPlatformData } from "./seed-defaults.js";
import { creditGameCoins, getOrCreateGameWallet } from "./wallet-service.js";

function getUtcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

function getYesterdayUtcKey() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return getUtcDateKey(d);
}

export async function getRewardsStatusForUser(userId) {
  await ensureDefaultPlatformData();
  const db = await getDb();
  const uid = String(userId);

  const [wallet, rewardDefs, claims, userDoc] = await Promise.all([
    getOrCreateGameWallet(uid),
    db.collection("rewards").find({ active: true }).sort({ day: 1, coins: 1 }).toArray(),
    db.collection("reward_claims").find({ userId: uid }).sort({ claimedAt: -1 }).limit(50).toArray(),
    ObjectId.isValid(uid) ? db.collection("users").findOne({ _id: new ObjectId(uid) }) : null,
  ]);

  const todayKey = getUtcDateKey();
  const yesterdayKey = getYesterdayUtcKey();

  const dailyClaims = claims.filter((c) => c.type === "daily");
  const claimedToday = dailyClaims.some((c) => c.claimKey === `daily:${todayKey}`);

  // Compute current consecutive streak
  let streak = 0;
  if (dailyClaims.length > 0) {
    const latest = dailyClaims[0];
    if (latest.claimKey === `daily:${todayKey}`) {
      streak = latest.streakDay || 1;
    } else if (latest.claimKey === `daily:${yesterdayKey}`) {
      streak = latest.streakDay || 1;
    } else {
      streak = 0;
    }
  }

  const nextDay = claimedToday ? streak : (streak % 7) + 1;
  const isVip = Boolean(userDoc?.vipUntil && new Date(userDoc.vipUntil) > new Date());

  const dailyCalendar = rewardDefs
    .filter((r) => r.type === "daily")
    .sort((a, b) => a.day - b.day)
    .map((r) => ({
      rewardKey: r.rewardKey,
      day: r.day,
      title: r.title,
      coins: r.coins,
      vipBonusCoins: isVip ? r.coins : 0,
      description: r.description,
      claimed: r.day < nextDay || (claimedToday && r.day === streak),
      claimable: !claimedToday && r.day === nextDay,
    }));

  const claimedSet = new Set(claims.map((c) => c.claimKey));
  const stats = userDoc?.stats || { wins: 0, matches: 0, captures: 0 };

  const achievements = rewardDefs
    .filter((r) => r.type === "achievement")
    .map((r) => {
      const currentVal = stats[r.targetStat] || 0;
      const unlocked = currentVal >= (r.targetValue || 1);
      const alreadyClaimed = claimedSet.has(`achievement:${r.rewardKey}`);
      return {
        rewardKey: r.rewardKey,
        title: r.title,
        description: r.description,
        coins: r.coins,
        progress: Math.min(currentVal, r.targetValue || 1),
        target: r.targetValue || 1,
        unlocked,
        claimed: alreadyClaimed,
        claimable: unlocked && !alreadyClaimed,
      };
    });

  const history = claims.map((c) => ({
    id: String(c._id),
    claimKey: c.claimKey,
    type: c.type,
    title: c.title,
    coins: c.coins,
    claimedAt: c.claimedAt ? new Date(c.claimedAt).toISOString() : null,
  }));

  return {
    wallet,
    isVip,
    streak,
    claimedToday,
    nextDay,
    referralCode: userDoc?.referralCode || userDoc?.playerId || "",
    dailyCalendar,
    achievements,
    history,
  };
}

export async function claimDailyRewardForUser(userId) {
  await ensureDefaultPlatformData();
  const db = await getDb();
  const uid = String(userId);
  const todayKey = getUtcDateKey();
  const yesterdayKey = getYesterdayUtcKey();
  const claimKey = `daily:${todayKey}`;

  // Determine next streak day
  const lastDaily = await db
    .collection("reward_claims")
    .findOne({ userId: uid, type: "daily" }, { sort: { claimedAt: -1 } });

  if (lastDaily && lastDaily.claimKey === claimKey) {
    return { ok: false, error: "You have already claimed today's daily reward!" };
  }

  let streakDay = 1;
  if (lastDaily && lastDaily.claimKey === `daily:${yesterdayKey}`) {
    streakDay = ((lastDaily.streakDay || 0) % 7) + 1;
  }

  const rewardDef = await db
    .collection("rewards")
    .findOne({ type: "daily", day: streakDay, active: true });

  if (!rewardDef) {
    return { ok: false, error: "Daily reward schedule is currently paused by Admin." };
  }

  const userDoc = ObjectId.isValid(uid)
    ? await db.collection("users").findOne({ _id: new ObjectId(uid) })
    : null;
  const isVip = Boolean(userDoc?.vipUntil && new Date(userDoc.vipUntil) > new Date());
  const totalCoins = isVip ? rewardDef.coins * 2 : rewardDef.coins;
  const now = new Date();

  // Atomic duplicate-claim guard using unique (userId, claimKey) index
  try {
    await db.collection("reward_claims").insertOne({
      userId: uid,
      claimKey,
      rewardKey: rewardDef.rewardKey,
      type: "daily",
      streakDay,
      title: isVip ? `${rewardDef.title} (2x VIP)` : rewardDef.title,
      coins: totalCoins,
      claimedAt: now,
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: false, error: "Today's daily reward has already been claimed." };
    }
    throw err;
  }

  const wallet = await creditGameCoins({
    userId: uid,
    type: "daily_reward",
    amount: totalCoins,
    referenceId: claimKey,
    description: `Day ${streakDay} Daily Login Reward${isVip ? " (VIP 2x)" : ""}`,
  });

  await db.collection("notifications").insertOne({
    userId: uid,
    type: "daily_reward",
    title: `Day ${streakDay} Reward Claimed!`,
    body: `+${totalCoins} Free Demo Coins added to your Game Wallet.`,
    data: { coins: totalCoins, day: streakDay },
    read: false,
    createdAt: now,
  });

  return { ok: true, coins: totalCoins, streakDay, wallet };
}

export async function claimAchievementForUser(userId, rewardKey) {
  await ensureDefaultPlatformData();
  const db = await getDb();
  const uid = String(userId);

  const def = await db
    .collection("rewards")
    .findOne({ rewardKey: String(rewardKey), type: "achievement", active: true });
  if (!def) return { ok: false, error: "Achievement not found." };

  const userDoc = ObjectId.isValid(uid)
    ? await db.collection("users").findOne({ _id: new ObjectId(uid) })
    : null;
  const statVal = userDoc?.stats?.[def.targetStat] || 0;
  if (statVal < (def.targetValue || 1)) {
    return { ok: false, error: "Achievement requirement not yet met." };
  }

  const claimKey = `achievement:${def.rewardKey}`;
  const now = new Date();
  try {
    await db.collection("reward_claims").insertOne({
      userId: uid,
      claimKey,
      rewardKey: def.rewardKey,
      type: "achievement",
      title: def.title,
      coins: def.coins,
      claimedAt: now,
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: false, error: "Achievement reward already claimed." };
    }
    throw err;
  }

  const wallet = await creditGameCoins({
    userId: uid,
    type: "achievement",
    amount: def.coins,
    referenceId: claimKey,
    description: `Achievement Unlocked: ${def.title}`,
  });

  return { ok: true, coins: def.coins, title: def.title, wallet };
}

export async function applyReferralBonus({ newUserId, referralCode }) {
  if (!referralCode) return { ok: false };
  await ensureDefaultPlatformData();
  const db = await getDb();
  const cleanCode = String(referralCode).trim().toUpperCase();

  const referrer = await db.collection("users").findOne({
    $or: [{ referralCode: cleanCode }, { playerId: cleanCode }],
  });
  if (!referrer || String(referrer._id) === String(newUserId)) return { ok: false };

  const refDef = await db.collection("rewards").findOne({ rewardKey: "referral_bonus", active: true });
  const bonusCoins = refDef?.coins || 500;
  const referrerId = String(referrer._id);
  const claimKey = `referral:${newUserId}`;
  const now = new Date();

  try {
    await db.collection("reward_claims").insertOne({
      userId: referrerId,
      claimKey,
      rewardKey: "referral_bonus",
      type: "referral",
      title: "Friend Referral Bonus",
      coins: bonusCoins,
      claimedAt: now,
    });
  } catch {
    return { ok: false };
  }

  await creditGameCoins({
    userId: referrerId,
    type: "referral",
    amount: bonusCoins,
    referenceId: claimKey,
    description: `Referral bonus for inviting a new player`,
  });

  await db.collection("notifications").insertOne({
    userId: referrerId,
    type: "daily_reward",
    title: "Referral Bonus Earned!",
    body: `Your friend joined Ludo Royal! +${bonusCoins} Demo Coins added to your Game Wallet.`,
    data: { coins: bonusCoins },
    read: false,
    createdAt: now,
  });

  return { ok: true, referrerId, bonusCoins };
}
