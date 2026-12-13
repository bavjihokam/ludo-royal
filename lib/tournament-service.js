// Royal Knockout Tournament Engine (4P & 8P Brackets, Free Demo Coins Only)
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { getSeatColors } from "./game-rules.js";
import { createInitialGameState } from "./game-engine.js";
import { creditGameCoins, debitGameCoins } from "./wallet-service.js";
import { computeUnlockedBadges, getLevelProgress } from "./progression.js";
import { sanitizeText } from "./validation.js";

function genTournamentId() {
  return `TRN-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
}

function genTourneyMatchId() {
  return `trn_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function serializeTournament(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    tournamentId: doc.tournamentId,
    title: doc.title,
    maxPlayers: doc.maxPlayers,
    variant: doc.variant || "rush",
    entryCoins: Number(doc.entryCoins || 0),
    prizeCoins: Number(doc.prizeCoins || 0),
    status: doc.status, // open | active | completed | cancelled
    participants: (doc.participants || []).map((p) => ({
      userId: String(p.userId),
      playerId: p.playerId,
      username: p.username,
      avatar: p.avatar || "crown",
      isBot: Boolean(p.isBot),
    })),
    rounds: (doc.rounds || []).map((r) => ({
      roundNumber: r.roundNumber,
      name: r.name,
      matches: (r.matches || []).map((m) => ({
        slot: m.slot,
        matchId: m.matchId || null,
        playerA: m.playerA || null,
        playerB: m.playerB || null,
        winner: m.winner || null,
        status: m.status || "pending",
      })),
    })),
    champion: doc.champion || null,
    createdBy: doc.createdBy || "system",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
  };
}

export async function ensureDefaultTournaments() {
  const db = await getDb();
  const openCount = await db
    .collection("tournaments")
    .countDocuments({ status: { $in: ["open", "active"] } });
  if (openCount > 0) return;

  const now = new Date();
  const defaults = [
    {
      tournamentId: genTournamentId(),
      title: "Royal Express 4P Cup (Rush)",
      maxPlayers: 4,
      variant: "rush",
      entryCoins: 0,
      prizeCoins: 500,
      status: "open",
      participants: [],
      rounds: [],
      champion: null,
      createdBy: "system",
      createdAt: now,
      updatedAt: now,
    },
    {
      tournamentId: genTournamentId(),
      title: "Imperial Gold 4P Cup (Classic)",
      maxPlayers: 4,
      variant: "classic",
      entryCoins: 100,
      prizeCoins: 1000,
      status: "open",
      participants: [],
      rounds: [],
      champion: null,
      createdBy: "system",
      createdAt: new Date(now.getTime() + 10),
      updatedAt: new Date(now.getTime() + 10),
    },
  ];
  await db.collection("tournaments").insertMany(defaults);
}

export async function listTournaments() {
  await ensureDefaultTournaments();
  const db = await getDb();
  const docs = await db
    .collection("tournaments")
    .find({})
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();
  return docs.map(serializeTournament);
}

export async function createTournament({
  title,
  maxPlayers = 4,
  variant = "rush",
  entryCoins = 0,
  prizeCoins = 500,
  createdBy = "admin",
}) {
  const db = await getDb();
  const cleanTitle = sanitizeText(title, 60) || "Royal Knockout Cup";
  const clampedMax = Number(maxPlayers) === 8 ? 8 : 4;
  const cleanVariant = variant === "classic" ? "classic" : "rush";
  const cleanEntry = Math.max(0, Math.min(5000, Math.floor(Number(entryCoins) || 0)));
  const cleanPrize = Math.max(100, Math.min(50000, Math.floor(Number(prizeCoins) || 500)));

  const now = new Date();
  const doc = {
    tournamentId: genTournamentId(),
    title: cleanTitle,
    maxPlayers: clampedMax,
    variant: cleanVariant,
    entryCoins: cleanEntry,
    prizeCoins: cleanPrize,
    status: "open",
    participants: [],
    rounds: [],
    champion: null,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection("tournaments").insertOne(doc);
  return { ok: true, tournament: serializeTournament(doc) };
}

async function spawnBracketMatch(db, tournament, roundNumber, slot, playerA, playerB) {
  // If both seats are AI bots, resolve immediately so human players don't wait!
  if (playerA.isBot && playerB.isBot) {
    const winner = crypto.randomInt(0, 2) === 0 ? playerA : playerB;
    return {
      matchId: null,
      status: "completed",
      winner,
    };
  }

  const matchId = genTourneyMatchId();
  const colors = getSeatColors(2);
  const mode = playerA.isBot || playerB.isBot ? "ai" : "online";
  const players = [
    { ...playerA, color: colors[0], aiDifficulty: playerA.isBot ? "medium" : null },
    { ...playerB, color: colors[1], aiDifficulty: playerB.isBot ? "medium" : null },
  ];

  const gameState = createInitialGameState(players, {
    matchId,
    mode,
    variant: tournament.variant || "rush",
    turnTimeoutMs: mode === "online" ? 30000 : 0,
  });

  const now = new Date();
  await db.collection("matches").insertOne({
    matchId,
    roomCode: null,
    mode,
    variant: gameState.variant,
    tournamentId: tournament.tournamentId,
    bracketRound: roundNumber,
    bracketSlot: slot,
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
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  return {
    matchId,
    status: "active",
    winner: null,
  };
}

async function startTournamentBracket(db, tournamentDoc) {
  const maxPlayers = tournamentDoc.maxPlayers === 8 ? 8 : 4;
  const participants = [...(tournamentDoc.participants || [])].slice(0, maxPlayers);

  // Build round skeleton
  const totalRounds = maxPlayers === 8 ? 3 : 2;
  const roundNames =
    maxPlayers === 8
      ? ["Quarterfinals", "Semifinals", "Grand Final"]
      : ["Semifinals", "Grand Final"];

  const rounds = [];
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = maxPlayers / Math.pow(2, r);
    const matches = [];
    for (let s = 0; s < matchCount; s++) {
      matches.push({
        slot: s,
        matchId: null,
        playerA: null,
        playerB: null,
        winner: null,
        status: "pending",
      });
    }
    rounds.push({ roundNumber: r, name: roundNames[r - 1], matches });
  }

  // Seed Round 1
  const r1 = rounds[0];
  for (let s = 0; s < r1.matches.length; s++) {
    const pA = participants[s * 2];
    const pB = participants[s * 2 + 1];
    r1.matches[s].playerA = pA;
    r1.matches[s].playerB = pB;
    const spawned = await spawnBracketMatch(db, tournamentDoc, 1, s, pA, pB);
    r1.matches[s].matchId = spawned.matchId;
    r1.matches[s].status = spawned.status;
    r1.matches[s].winner = spawned.winner;
  }

  // Cascade any instant bot-vs-bot winners into Round 2+
  await cascadeResolvedSlots(db, tournamentDoc, rounds);

  const finalMatch = rounds[rounds.length - 1].matches[0];
  const isCompleted = finalMatch.status === "completed" && Boolean(finalMatch.winner);

  const updated = await db.collection("tournaments").findOneAndUpdate(
    { tournamentId: tournamentDoc.tournamentId },
    {
      $set: {
        status: isCompleted ? "completed" : "active",
        participants,
        rounds,
        champion: isCompleted ? finalMatch.winner : null,
        completedAt: isCompleted ? new Date() : null,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return serializeTournament(updated);
}

async function cascadeResolvedSlots(db, tournamentDoc, rounds) {
  for (let rIdx = 0; rIdx < rounds.length - 1; rIdx++) {
    const curRound = rounds[rIdx];
    const nextRound = rounds[rIdx + 1];

    for (const m of curRound.matches) {
      if (m.status === "completed" && m.winner) {
        const nextSlot = Math.floor(m.slot / 2);
        const target = nextRound.matches[nextSlot];
        if (m.slot % 2 === 0) target.playerA = m.winner;
        else target.playerB = m.winner;
      }
    }

    for (const nm of nextRound.matches) {
      if (nm.status === "pending" && nm.playerA && nm.playerB) {
        const spawned = await spawnBracketMatch(
          db,
          tournamentDoc,
          nextRound.roundNumber,
          nm.slot,
          nm.playerA,
          nm.playerB
        );
        nm.matchId = spawned.matchId;
        nm.status = spawned.status;
        nm.winner = spawned.winner;
      }
    }
  }
}

export async function joinTournament({ tournamentId, user }) {
  const db = await getDb();
  const doc = await db.collection("tournaments").findOne({ tournamentId: String(tournamentId) });
  if (!doc) return { ok: false, error: "Tournament not found." };
  if (doc.status !== "open") return { ok: false, error: "Registration is closed for this cup." };

  const already = (doc.participants || []).some((p) => String(p.userId) === String(user.id));
  if (already) return { ok: true, tournament: serializeTournament(doc) };

  if ((doc.participants || []).length >= doc.maxPlayers) {
    return { ok: false, error: "Tournament is already full." };
  }

  if (doc.entryCoins > 0) {
    const debit = await debitGameCoins({
      userId: user.id,
      type: "tournament_entry",
      amount: doc.entryCoins,
      referenceId: doc.tournamentId,
      description: `Entry fee for ${doc.title} (Demo Coins)`,
    });
    if (!debit.ok) {
      return { ok: false, error: debit.error || "Insufficient Demo Coins in Game Wallet." };
    }
  }

  const participant = {
    userId: String(user.id),
    playerId: user.playerId,
    username: user.username,
    avatar: user.avatar || "crown",
    isBot: false,
  };

  const updated = await db.collection("tournaments").findOneAndUpdate(
    { tournamentId: doc.tournamentId, status: "open" },
    {
      $push: { participants: participant },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after" }
  );

  if (!updated) return { ok: false, error: "Could not join tournament." };

  if (updated.participants.length >= updated.maxPlayers) {
    const started = await startTournamentBracket(db, updated);
    return { ok: true, tournament: started, started: true };
  }

  return { ok: true, tournament: serializeTournament(updated), started: false };
}

export async function leaveTournament({ tournamentId, userId }) {
  const db = await getDb();
  const doc = await db.collection("tournaments").findOne({ tournamentId: String(tournamentId) });
  if (!doc) return { ok: false, error: "Tournament not found." };
  if (doc.status !== "open") return { ok: false, error: "Cannot leave once tournament starts." };

  const wasIn = (doc.participants || []).some((p) => String(p.userId) === String(userId));
  if (!wasIn) return { ok: true, tournament: serializeTournament(doc) };

  const remaining = doc.participants.filter((p) => String(p.userId) !== String(userId));
  const updated = await db.collection("tournaments").findOneAndUpdate(
    { tournamentId: doc.tournamentId, status: "open" },
    { $set: { participants: remaining, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (doc.entryCoins > 0) {
    await creditGameCoins({
      userId: String(userId),
      type: "tournament_refund",
      amount: doc.entryCoins,
      referenceId: doc.tournamentId,
      description: `Entry refund for ${doc.title}`,
    }).catch(() => {});
  }

  return { ok: true, tournament: serializeTournament(updated) };
}

export async function fillBotsAndStartTournament({ tournamentId, userId }) {
  const db = await getDb();
  const doc = await db.collection("tournaments").findOne({ tournamentId: String(tournamentId) });
  if (!doc) return { ok: false, error: "Tournament not found." };
  if (doc.status !== "open") return { ok: false, error: "Tournament already started." };

  const isJoined = (doc.participants || []).some((p) => String(p.userId) === String(userId));
  if (!isJoined) return { ok: false, error: "Join the tournament first before starting." };

  const botNames = [
    "Baron Byte",
    "Countess Nova",
    "Duke Apex",
    "Sir Dice",
    "Lady Crown",
    "Lord Blitz",
    "Knight Star",
  ];
  const botAvatars = ["knight", "dragon", "lion", "tiger", "eagle", "fox", "owl"];

  const filled = [...(doc.participants || [])];
  let bIdx = 0;
  while (filled.length < doc.maxPlayers) {
    filled.push({
      userId: `tbot_${doc.tournamentId}_${bIdx + 1}_${crypto.randomBytes(2).toString("hex")}`,
      playerId: `AI-CUP${bIdx + 1}`,
      username: botNames[bIdx % botNames.length],
      avatar: botAvatars[bIdx % botAvatars.length],
      isBot: true,
    });
    bIdx += 1;
  }

  const started = await startTournamentBracket(db, { ...doc, participants: filled });
  return { ok: true, tournament: started };
}

export async function advanceTournamentOnMatchFinish({ matchDoc, finalState }) {
  if (!matchDoc?.tournamentId || !finalState?.winnerId) return;
  const db = await getDb();
  const doc = await db.collection("tournaments").findOne({ tournamentId: matchDoc.tournamentId });
  if (!doc || doc.status !== "active") return;

  const rounds = JSON.parse(JSON.stringify(doc.rounds || []));
  const round = rounds.find((r) => r.roundNumber === matchDoc.bracketRound);
  if (!round) return;

  const slotMatch = round.matches.find((m) => m.slot === matchDoc.bracketSlot);
  if (!slotMatch || slotMatch.status === "completed") return;

  const winnerPlayer =
    slotMatch.playerA && String(slotMatch.playerA.userId) === String(finalState.winnerId)
      ? slotMatch.playerA
      : slotMatch.playerB && String(slotMatch.playerB.userId) === String(finalState.winnerId)
        ? slotMatch.playerB
        : {
            userId: String(finalState.winnerId),
            username: finalState.rankings?.[0]?.username || "Champion",
            avatar: finalState.rankings?.[0]?.avatar || "crown",
            isBot: Boolean(finalState.rankings?.[0]?.isBot),
          };

  slotMatch.winner = winnerPlayer;
  slotMatch.status = "completed";

  await cascadeResolvedSlots(db, doc, rounds);

  const finalSlot = rounds[rounds.length - 1].matches[0];
  const completed = finalSlot.status === "completed" && Boolean(finalSlot.winner);
  const now = new Date();

  await db.collection("tournaments").updateOne(
    { tournamentId: doc.tournamentId },
    {
      $set: {
        rounds,
        status: completed ? "completed" : "active",
        champion: completed ? finalSlot.winner : null,
        completedAt: completed ? now : null,
        updatedAt: now,
      },
    }
  );

  // Pay out Demo Coin Prize + XP + Cup Champion Badge if a real player won the Final!
  if (completed && finalSlot.winner && !finalSlot.winner.isBot && ObjectId.isValid(finalSlot.winner.userId)) {
    const uid = String(finalSlot.winner.userId);
    if (doc.prizeCoins > 0) {
      await creditGameCoins({
        userId: uid,
        type: "tournament_win",
        amount: doc.prizeCoins,
        referenceId: doc.tournamentId,
        description: `Champion Prize — ${doc.title} (Demo Coins)`,
      }).catch(() => {});
    }

    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(uid) });
    if (userDoc) {
      const nextXp = (userDoc.xp || 0) + 250;
      const lvl = getLevelProgress(nextXp);
      const nextBadges = computeUnlockedBadges({
        stats: userDoc.stats || {},
        existingBadges: userDoc.badges || [],
        extras: { wonTournament: true },
      });
      await db.collection("users").updateOne(
        { _id: new ObjectId(uid) },
        {
          $set: {
            xp: nextXp,
            level: lvl.level,
            badges: nextBadges,
            updatedAt: now,
          },
        }
      );
    }
  }
}
