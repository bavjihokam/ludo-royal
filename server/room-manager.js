// Real-Time Private & Public Room Manager (Backed by MongoDB)
const crypto = require("crypto");
const { getDb } = require("../lib/mongodb.js");
const { getSeatColors } = require("../lib/game-rules.js");
const { createInitialGameState } = require("../lib/game-engine.js");

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function generateMatchId(prefix = "lr") {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

async function createRoom({ host, mode = "private", maxPlayers = 4, name = "", variant = "classic" }) {
  const db = await getDb();
  const cleanVariant = ["classic", "rush", "team2v2"].includes(String(variant)) ? String(variant) : "classic";
  const clampedMax = cleanVariant === "team2v2" ? 4 : [2, 3, 4].includes(Number(maxPlayers)) ? Number(maxPlayers) : 4;
  const seatColors = getSeatColors(clampedMax);

  let roomCode = generateRoomCode();
  for (let i = 0; i < 6; i++) {
    const exists = await db.collection("rooms").findOne({ roomCode });
    if (!exists) break;
    roomCode = generateRoomCode();
  }

  const now = new Date();
  const roomDoc = {
    roomCode,
    name: name || `${host.username}'s Royal Table`,
    mode, // private | online
    variant: cleanVariant,
    maxPlayers: clampedMax,
    status: "waiting", // waiting | playing | finished
    hostId: String(host.userId),
    matchId: null,
    players: [
      {
        userId: String(host.userId),
        playerId: host.playerId,
        username: host.username,
        avatar: host.avatar || "crown",
        color: seatColors[0],
        isHost: true,
        isBot: false,
        aiDifficulty: null,
        ready: true,
        joinedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  await db.collection("rooms").insertOne(roomDoc);
  return sanitizeRoom(roomDoc);
}

async function getRoomByCode(roomCode) {
  const db = await getDb();
  const doc = await db.collection("rooms").findOne({ roomCode: String(roomCode).toUpperCase() });
  return doc ? sanitizeRoom(doc) : null;
}

async function listPublicWaitingRooms() {
  const db = await getDb();
  const docs = await db
    .collection("rooms")
    .find({ status: "waiting", mode: "online" })
    .sort({ createdAt: -1 })
    .limit(20)
    .toArray();
  return docs.map(sanitizeRoom);
}

async function joinRoom({ roomCode, user }) {
  const db = await getDb();
  const code = String(roomCode || "").trim().toUpperCase();
  const room = await db.collection("rooms").findOne({ roomCode: code });

  if (!room) return { ok: false, error: "Room not found. Check the 6-character code." };
  if (room.status === "finished") return { ok: false, error: "This room has already finished." };

  const alreadyIn = room.players.find((p) => String(p.userId) === String(user.userId));
  if (alreadyIn) {
    return { ok: true, room: sanitizeRoom(room) };
  }

  if (room.status !== "waiting") {
    return { ok: false, error: "Match already in progress." };
  }
  if (room.players.length >= room.maxPlayers) {
    return { ok: false, error: "Room is already full." };
  }

  const seatColors = getSeatColors(room.maxPlayers);
  const usedColors = new Set(room.players.map((p) => p.color));
  const nextColor = seatColors.find((c) => !usedColors.has(c)) || seatColors[room.players.length];

  const newPlayer = {
    userId: String(user.userId),
    playerId: user.playerId,
    username: user.username,
    avatar: user.avatar || "crown",
    color: nextColor,
    isHost: false,
    isBot: false,
    aiDifficulty: null,
    ready: true,
    joinedAt: new Date(),
  };

  const updated = await db.collection("rooms").findOneAndUpdate(
    { roomCode: code, status: "waiting" },
    {
      $push: { players: newPlayer },
      $set: { updatedAt: new Date() },
    },
    { returnDocument: "after" }
  );

  if (!updated) return { ok: false, error: "Unable to join room." };
  return { ok: true, room: sanitizeRoom(updated) };
}

async function addBotToRoom({ roomCode, hostUserId, difficulty = "medium" }) {
  const db = await getDb();
  const code = String(roomCode).toUpperCase();
  const room = await db.collection("rooms").findOne({ roomCode: code });
  if (!room) return { ok: false, error: "Room not found." };
  if (String(room.hostId) !== String(hostUserId)) {
    return { ok: false, error: "Only the room host can add AI bots." };
  }
  if (room.status !== "waiting") return { ok: false, error: "Match already started." };
  if (room.players.length >= room.maxPlayers) return { ok: false, error: "Room is full." };

  const seatColors = getSeatColors(room.maxPlayers);
  const usedColors = new Set(room.players.map((p) => p.color));
  const nextColor = seatColors.find((c) => !usedColors.has(c)) || "blue";
  const botNum = room.players.filter((p) => p.isBot).length + 1;
  const diffLabel = difficulty.charAt(0).toUpperCase() + difficulty.slice(1);

  const botPlayer = {
    userId: `bot_${code}_${Date.now().toString(36)}_${botNum}`,
    playerId: `AI-${diffLabel.toUpperCase().slice(0, 3)}${botNum}`,
    username: `Royal Bot ${botNum} (${diffLabel})`,
    avatar: "knight",
    color: nextColor,
    isHost: false,
    isBot: true,
    aiDifficulty: difficulty,
    ready: true,
    joinedAt: new Date(),
  };

  const updated = await db.collection("rooms").findOneAndUpdate(
    { roomCode: code },
    { $push: { players: botPlayer }, $set: { updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  return { ok: true, room: sanitizeRoom(updated) };
}

async function leaveRoom({ roomCode, userId }) {
  const db = await getDb();
  const code = String(roomCode).toUpperCase();
  const room = await db.collection("rooms").findOne({ roomCode: code });
  if (!room) return { ok: false, error: "Room not found." };

  const remaining = room.players.filter((p) => String(p.userId) !== String(userId));
  const remainingHumans = remaining.filter((p) => !p.isBot);

  if (remainingHumans.length === 0 && room.status === "waiting") {
    await db.collection("rooms").deleteOne({ roomCode: code });
    return { ok: true, deleted: true, room: null };
  }

  let nextHostId = room.hostId;
  if (String(room.hostId) === String(userId) && remainingHumans.length > 0) {
    nextHostId = String(remainingHumans[0].userId);
    for (const p of remaining) {
      p.isHost = String(p.userId) === nextHostId;
    }
  }

  const updated = await db.collection("rooms").findOneAndUpdate(
    { roomCode: code },
    {
      $set: {
        players: remaining,
        hostId: nextHostId,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return { ok: true, deleted: false, room: sanitizeRoom(updated) };
}

async function kickFromRoom({ roomCode, hostUserId, targetUserId }) {
  const db = await getDb();
  const code = String(roomCode).toUpperCase();
  const room = await db.collection("rooms").findOne({ roomCode: code });
  if (!room) return { ok: false, error: "Room not found." };
  if (String(room.hostId) !== String(hostUserId)) {
    return { ok: false, error: "Only the room host can remove players." };
  }
  if (String(targetUserId) === String(hostUserId)) {
    return { ok: false, error: "Host cannot kick themselves." };
  }
  return leaveRoom({ roomCode: code, userId: targetUserId });
}

async function startRoomMatch({ roomCode, hostUserId }) {
  const db = await getDb();
  const code = String(roomCode).toUpperCase();
  const room = await db.collection("rooms").findOne({ roomCode: code });

  if (!room) return { ok: false, error: "Room not found." };
  if (String(room.hostId) !== String(hostUserId)) {
    return { ok: false, error: "Only the host can start the match." };
  }
  if (room.status !== "waiting") {
    return { ok: false, error: "Match already started.", matchId: room.matchId };
  }
  if (room.players.length < 2) {
    return { ok: false, error: "Need at least 2 players to start." };
  }

  const matchId = generateMatchId(room.mode === "private" ? "prv" : "onl");
  const seatColors = getSeatColors(room.players.length);
  const orderedPlayers = room.players.map((p, idx) => ({
    ...p,
    color: seatColors[idx],
  }));

  const gameState = createInitialGameState(orderedPlayers, {
    matchId,
    mode: room.mode,
    variant: room.variant || "classic",
    turnTimeoutMs: 30000,
  });

  const now = new Date();
  await db.collection("matches").insertOne({
    matchId,
    roomId: String(room._id),
    roomCode: code,
    mode: room.mode,
    variant: gameState.variant,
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

  const updatedRoom = await db.collection("rooms").findOneAndUpdate(
    { roomCode: code },
    {
      $set: {
        status: "playing",
        matchId,
        players: orderedPlayers,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  return {
    ok: true,
    matchId,
    room: sanitizeRoom(updatedRoom),
    gameState,
  };
}

function sanitizeRoom(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    roomCode: doc.roomCode,
    name: doc.name,
    mode: doc.mode,
    variant: doc.variant || "classic",
    maxPlayers: doc.maxPlayers,
    status: doc.status,
    hostId: doc.hostId,
    matchId: doc.matchId || null,
    players: (doc.players || []).map((p) => ({
      userId: String(p.userId),
      playerId: p.playerId,
      username: p.username,
      avatar: p.avatar || "crown",
      color: p.color,
      isHost: Boolean(p.isHost),
      isBot: Boolean(p.isBot),
      aiDifficulty: p.aiDifficulty || null,
      ready: p.ready !== false,
    })),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

module.exports = {
  generateRoomCode,
  generateMatchId,
  createRoom,
  getRoomByCode,
  listPublicWaitingRooms,
  joinRoom,
  addBotToRoom,
  leaveRoom,
  kickFromRoom,
  startRoomMatch,
  sanitizeRoom,
};
