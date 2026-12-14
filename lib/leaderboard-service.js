// Persistent Match Completion, Game History, Demo Coin Rewards & Leaderboard Updates
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";
import { computeUnlockedBadges, getLevelProgress } from "./progression.js";
import { advanceTournamentOnMatchFinish } from "./tournament-service.js";
import { addClubTrophiesForWinner } from "./club-service.js";
import { getUtcDateKey } from "./spin-service.js";

export function getPeriodKeys(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");

  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);

  return {
    global: "all",
    monthly: `${y}-${m}`,
    weekly: `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`,
  };
}

export async function recordCompletedMatch(finalState, meta = {}) {
  if (!finalState || finalState.status !== "finished") return { ok: false };

  const db = await getDb();
  const matchId = finalState.matchId;

  const existing = await db.collection("matches").findOne({ matchId });
  if (existing && existing.statsRecorded) {
    return { ok: true, alreadyRecorded: true };
  }

  const now = new Date();
  const startedAt = finalState.startedAt ? new Date(finalState.startedAt) : now;
  const durationSec = Math.max(1, Math.round((now.getTime() - startedAt.getTime()) / 1000));
  const rankings = finalState.rankings || [];
  const periodKeys = getPeriodKeys(now);
  const isTestRoom = Boolean(finalState.isTestRoom || existing?.isTestRoom);

  await db.collection("matches").updateOne(
    { matchId },
    {
      $set: {
        matchId,
        roomId: meta.roomId || existing?.roomId || null,
        roomCode: meta.roomCode || existing?.roomCode || null,
        mode: finalState.mode || meta.mode || "online",
        isTestRoom,
        status: "finished",
        players: finalState.players.map((p) => ({
          userId: p.userId,
          playerId: p.playerId,
          username: p.username,
          avatar: p.avatar,
          color: p.color,
          isBot: Boolean(p.isBot),
          captures: p.captures || 0,
          tokensHome: p.finishedCount || 0,
        })),
        gameState: finalState,
        winnerId: finalState.winnerId,
        rankings,
        turnCount: finalState.turnNumber || 0,
        durationSec,
        startedAt,
        finishedAt: now,
        updatedAt: now,
        statsRecorded: true,
      },
      $setOnInsert: {
        createdAt: startedAt,
      },
    },
    { upsert: true }
  );

  if (meta.roomCode || existing?.roomCode) {
    await db.collection("rooms").updateOne(
      { roomCode: meta.roomCode || existing.roomCode },
      { $set: { status: "finished", updatedAt: now } }
    );
  }

  // STRICT RULE: Test rooms NEVER award competitive rankings, leaderboard points, or coin rewards!
  if (isTestRoom) {
    return { ok: true, testRoomExcluded: true };
  }

  const isRankedMode = finalState.mode !== "local";
  const settings = await db.collection("platform_settings").findOne({ key: "global" });
  const winDemoCoins = Number(settings?.matchWinDemoCoins || 150);

  for (const entry of rankings) {
    if (entry.isBot) continue;
    if (!ObjectId.isValid(entry.userId)) continue;

    const won = entry.rank === 1;
    const pointsEarned = won
      ? finalState.mode === "ai"
        ? 40
        : 100
      : entry.rank === 2
        ? 30
        : 10;

    const opponents = rankings
      .filter((r) => r.userId !== entry.userId)
      .map((r) => ({
        username: r.username,
        color: r.color,
        rank: r.rank,
        isBot: Boolean(r.isBot),
      }));

    await db.collection("game_history").insertOne({
      matchId,
      userId: entry.userId,
      mode: finalState.mode || "online",
      placement: entry.rank,
      won,
      captures: entry.captures || 0,
      tokensHome: entry.tokensHome || 0,
      pointsEarned: isRankedMode ? pointsEarned : 0,
      opponents,
      durationSec,
      completedAt: now,
    });

    if (!isRankedMode) continue;

    // Award free demo coins to Game Wallet for match victory
    if (won && winDemoCoins > 0) {
      try {
        await creditGameCoins({
          userId: entry.userId,
          type: "match_win",
          amount: finalState.mode === "ai" ? Math.round(winDemoCoins * 0.5) : winDemoCoins,
          referenceId: matchId,
          description: `Match Victory Bonus (${finalState.mode.toUpperCase()})`,
        });
      } catch {
        // Non-blocking
      }
    }

    const userObjectId = new ObjectId(entry.userId);
    const userDoc = await db.collection("users").findOne({ _id: userObjectId });
    if (!userDoc) continue;

    const nextMatches = (userDoc.stats?.matches || 0) + 1;
    const nextWins = (userDoc.stats?.wins || 0) + (won ? 1 : 0);
    const nextCaptures = (userDoc.stats?.captures || 0) + (entry.captures || 0);
    const nextPoints = (userDoc.stats?.points || 0) + pointsEarned;
    const nextWinRate = Math.round((nextWins / nextMatches) * 1000) / 10;

    // XP & Achievement Badges Progression
    const xpGained =
      25 +
      (won ? (finalState.mode === "ai" ? 35 : 75) : 0) +
      Math.min(10, entry.captures || 0) * 10;
    const nextXp = (userDoc.xp || 0) + xpGained;
    const seasonXpGained = 20 + (won ? 35 : 0) + Math.min(5, entry.captures || 0) * 5;
    const nextSeasonXp = Number(userDoc.seasonXp || 0) + seasonXpGained;
    const levelInfo = getLevelProgress(nextXp);
    const nextBadges = computeUnlockedBadges({
      stats: {
        matches: nextMatches,
        wins: nextWins,
        captures: nextCaptures,
        winRate: nextWinRate,
      },
      existingBadges: userDoc.badges || [],
    });

    // Win Streak & Daily Missions Tracking
    const nextWinStreak = won ? Number(userDoc.winStreak || 0) + 1 : 0;
    const nextBestStreak = Math.max(Number(userDoc.bestWinStreak || 0), nextWinStreak);
    const todayKey = getUtcDateKey(now);
    const prevDm =
      userDoc.dailyMissions?.dateKey === todayKey
        ? userDoc.dailyMissions
        : { dateKey: todayKey, matches: 0, wins: 0, captures: 0 };
    const nextDailyMissions = {
      dateKey: todayKey,
      matches: Number(prevDm.matches || 0) + 1,
      wins: Number(prevDm.wins || 0) + (won ? 1 : 0),
      captures: Number(prevDm.captures || 0) + (entry.captures || 0),
    };

    await db.collection("users").updateOne(
      { _id: userObjectId },
      {
        $set: {
          "stats.matches": nextMatches,
          "stats.wins": nextWins,
          "stats.captures": nextCaptures,
          "stats.points": nextPoints,
          "stats.winRate": nextWinRate,
          xp: nextXp,
          seasonXp: nextSeasonXp,
          level: levelInfo.level,
          badges: nextBadges,
          winStreak: nextWinStreak,
          bestWinStreak: nextBestStreak,
          dailyMissions: nextDailyMissions,
          updatedAt: now,
        },
      }
    );

    if (won) {
      await addClubTrophiesForWinner(entry.userId, finalState.mode === "ai" ? 5 : 15);
    }

    const periods = [
      { period: "global", periodKey: periodKeys.global },
      { period: "weekly", periodKey: periodKeys.weekly },
      { period: "monthly", periodKey: periodKeys.monthly },
    ];

    for (const p of periods) {
      const lbCol = db.collection("leaderboard");
      const currentLb = await lbCol.findOne({
        period: p.period,
        periodKey: p.periodKey,
        userId: entry.userId,
      });

      const lbMatches = (currentLb?.matches || 0) + 1;
      const lbWins = (currentLb?.wins || 0) + (won ? 1 : 0);
      const lbPoints = (currentLb?.points || 0) + pointsEarned;
      const lbCaptures = (currentLb?.captures || 0) + (entry.captures || 0);
      const lbWinRate = Math.round((lbWins / lbMatches) * 1000) / 10;

      await lbCol.updateOne(
        { period: p.period, periodKey: p.periodKey, userId: entry.userId },
        {
          $set: {
            userId: entry.userId,
            playerId: userDoc.playerId,
            username: userDoc.username,
            avatar: userDoc.avatar || "crown",
            period: p.period,
            periodKey: p.periodKey,
            wins: lbWins,
            matches: lbMatches,
            captures: lbCaptures,
            points: lbPoints,
            winRate: lbWinRate,
            updatedAt: now,
          },
        },
        { upsert: true }
      );
    }
  }

  // If this match belonged to a Knockout Tournament bracket, advance winner automatically
  if (existing?.tournamentId) {
    try {
      await advanceTournamentOnMatchFinish({ matchDoc: existing, finalState });
    } catch (err) {
      console.error("[Tournament Advance Error]", err.message);
    }
  }

  return { ok: true };
}
