// Daily Mini-Missions / Quests Service (Free Demo Coins + XP, Duplicate-Claim Guarded)
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";
import { getLevelProgress } from "./progression.js";
import { getUtcDateKey } from "./spin-service.js";

export const DAILY_MISSIONS = [
  {
    key: "play_2",
    title: "Arena Warmup",
    desc: "Complete 2 matches today",
    stat: "matches",
    target: 2,
    coins: 100,
    xp: 20,
    icon: "🎲",
  },
  {
    key: "capture_3",
    title: "Token Hunter",
    desc: "Capture 3 opponent tokens today",
    stat: "captures",
    target: 3,
    coins: 150,
    xp: 30,
    icon: "⚔️",
  },
  {
    key: "win_1",
    title: "Daily Champion",
    desc: "Win 1 ranked match today",
    stat: "wins",
    target: 1,
    coins: 200,
    xp: 50,
    icon: "👑",
  },
];

export async function getDailyMissionsForUser(userId) {
  const db = await getDb();
  const uid = String(userId);
  const dateKey = getUtcDateKey();

  const [userDoc, claims] = await Promise.all([
    ObjectId.isValid(uid)
      ? db.collection("users").findOne(
          { _id: new ObjectId(uid) },
          { projection: { dailyMissions: 1, winStreak: 1, bestWinStreak: 1 } }
        )
      : null,
    db
      .collection("reward_claims")
      .find({ userId: uid, claimKey: { $regex: `^mission:${dateKey}:` } })
      .toArray(),
  ]);

  const progress =
    userDoc?.dailyMissions?.dateKey === dateKey
      ? userDoc.dailyMissions
      : { dateKey, matches: 0, wins: 0, captures: 0 };

  const claimedSet = new Set(claims.map((c) => c.claimKey));

  return {
    dateKey,
    winStreak: Number(userDoc?.winStreak || 0),
    bestWinStreak: Number(userDoc?.bestWinStreak || 0),
    missions: DAILY_MISSIONS.map((m) => {
      const current = Number(progress[m.stat] || 0);
      const claimKey = `mission:${dateKey}:${m.key}`;
      const claimed = claimedSet.has(claimKey);
      return {
        ...m,
        current: Math.min(m.target, current),
        completed: current >= m.target,
        claimed,
      };
    }),
  };
}

export async function claimDailyMission(userId, missionKey) {
  const mission = DAILY_MISSIONS.find((m) => m.key === String(missionKey));
  if (!mission) return { ok: false, error: "Mission not found." };

  const status = await getDailyMissionsForUser(userId);
  const item = status.missions.find((m) => m.key === mission.key);
  if (!item) return { ok: false, error: "Mission not found." };
  if (item.claimed) return { ok: false, error: "You already claimed this mission today!" };
  if (!item.completed) {
    return {
      ok: false,
      error: `Progress ${item.current}/${item.target} — complete the mission first!`,
    };
  }

  const db = await getDb();
  const uid = String(userId);
  const claimKey = `mission:${status.dateKey}:${mission.key}`;
  const now = new Date();

  try {
    await db.collection("reward_claims").insertOne({
      userId: uid,
      claimKey,
      rewardKey: `mission_${mission.key}`,
      type: "daily_mission",
      title: `Daily Mission: ${mission.title}`,
      coins: mission.coins,
      claimedAt: now,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return { ok: false, error: "Mission reward already claimed today." };
    }
    throw err;
  }

  await creditGameCoins({
    userId: uid,
    type: "achievement",
    amount: mission.coins,
    referenceId: claimKey,
    description: `Daily Mission Completed: ${mission.title}`,
  });

  if (ObjectId.isValid(uid)) {
    const u = await db.collection("users").findOne({ _id: new ObjectId(uid) });
    if (u) {
      const nextXp = (u.xp || 0) + mission.xp;
      const lv = getLevelProgress(nextXp);
      await db.collection("users").updateOne(
        { _id: new ObjectId(uid) },
        { $set: { xp: nextXp, level: lv.level, updatedAt: now } }
      );
    }
  }

  return { ok: true, coins: mission.coins, xp: mission.xp, title: mission.title };
}
