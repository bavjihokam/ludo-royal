// Real-Time Online Matchmaking Queues (Quick Match 2P & Online 2P/4P)
const { getDb } = require("../lib/mongodb.js");
const { createInitialGameState } = require("../lib/game-engine.js");
const { getSeatColors } = require("../lib/game-rules.js");
const { generateMatchId, generateRoomCode } = require("./room-manager.js");

class MatchmakingService {
  constructor() {
    this.queues = {
      quick: [], // 2 players
      online2: [], // 2 players
      online4: [], // 4 players
    };
  }

  getRequiredCount(queueKey) {
    if (queueKey === "online4") return 4;
    return 2;
  }

  removePlayer(userId) {
    const uid = String(userId);
    for (const key of Object.keys(this.queues)) {
      this.queues[key] = this.queues[key].filter((item) => item.user.userId !== uid);
    }
  }

  getQueueSnapshot() {
    return {
      quick: this.queues.quick.length,
      online2: this.queues.online2.length,
      online4: this.queues.online4.length,
    };
  }

  async enqueue(queueKey, user, socketId) {
    const key = this.queues[queueKey] ? queueKey : "quick";
    this.removePlayer(user.userId);

    this.queues[key].push({
      user: {
        userId: String(user.userId),
        playerId: user.playerId,
        username: user.username,
        avatar: user.avatar || "crown",
      },
      socketId,
      joinedAt: Date.now(),
    });

    const required = this.getRequiredCount(key);
    if (this.queues[key].length < required) {
      return {
        matched: false,
        queueKey: key,
        waitingCount: this.queues[key].length,
        required,
      };
    }

    const picked = this.queues[key].splice(0, required);
    const mode = key === "quick" ? "quick" : "online";
    const matchId = generateMatchId(mode === "quick" ? "qck" : "onl");
    const roomCode = generateRoomCode();
    const colors = getSeatColors(picked.length);

    const players = picked.map((entry, idx) => ({
      ...entry.user,
      color: colors[idx],
      isHost: idx === 0,
      isBot: false,
      aiDifficulty: null,
      isConnected: true,
    }));

    const gameState = createInitialGameState(players, {
      matchId,
      mode,
      turnTimeoutMs: 30000,
    });

    const db = await getDb();
    const now = new Date();

    await db.collection("rooms").insertOne({
      roomCode,
      name: mode === "quick" ? "Quick Royal Match" : `Online ${required}P Arena`,
      mode,
      maxPlayers: required,
      status: "playing",
      hostId: players[0].userId,
      matchId,
      players,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection("matches").insertOne({
      matchId,
      roomCode,
      mode,
      status: "active",
      players: gameState.players.map((p) => ({
        userId: p.userId,
        playerId: p.playerId,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        isBot: false,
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
      matched: true,
      matchId,
      roomCode,
      mode,
      picked,
      gameState,
    };
  }
}

module.exports = { MatchmakingService };
