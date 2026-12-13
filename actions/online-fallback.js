"use server";

// Real MongoDB-Backed Server Actions for Online Rooms, Matchmaking, Live Match Sync & Admin Spectator
// Automatically used when deployed on Serverless hosts (like Vercel) where custom Socket.IO server.js isn't running.
import crypto from "crypto";
import { getDb } from "@/lib/mongodb";
import { requireSessionFast, requireUser } from "@/lib/auth";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { canWatchMatch } from "@/lib/admin-rbac";
import { getSeatColors } from "@/lib/game-rules";
import { createInitialGameState, forfeitPlayer } from "@/lib/game-engine";
import { recordGameEvent } from "@/lib/game-audit";
import { recordCompletedMatch } from "@/lib/leaderboard-service";
import { sanitizeText } from "@/lib/validation";

function genRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

function genMatchId(prefix = "onl") {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

function sanitizeRoomDoc(doc) {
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

export async function listPublicRoomsAction() {
  try {
    await requireUser();
    const db = await getDb();
    const docs = await db
      .collection("rooms")
      .find({ status: "waiting", mode: "online" })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();
    return { ok: true, rooms: docs.map(sanitizeRoomDoc) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function createRoomAction({ mode = "private", maxPlayers = 4, name = "", variant = "classic" } = {}) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const cleanMode = mode === "online" ? "online" : "private";
    const cleanVariant = ["classic", "rush", "team2v2"].includes(String(variant)) ? String(variant) : "classic";
    const clampedMax = cleanVariant === "team2v2" ? 4 : [2, 3, 4].includes(Number(maxPlayers)) ? Number(maxPlayers) : 4;
    const colors = getSeatColors(clampedMax);

    let roomCode = genRoomCode();
    for (let i = 0; i < 6; i++) {
      if (!(await db.collection("rooms").findOne({ roomCode }))) break;
      roomCode = genRoomCode();
    }

    const now = new Date();
    const doc = {
      roomCode,
      name: sanitizeText(name, 40) || `${user.username}'s Royal Table`,
      mode: cleanMode,
      variant: cleanVariant,
      maxPlayers: clampedMax,
      status: "waiting",
      hostId: user.id,
      matchId: null,
      players: [
        {
          userId: user.id,
          playerId: user.playerId,
          username: user.username,
          avatar: user.avatar || "crown",
          color: colors[0],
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

    await db.collection("rooms").insertOne(doc);
    return { ok: true, room: sanitizeRoomDoc(doc) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function joinRoomAction(roomCodeRaw) {
  try {
    const user = await requireUser();
    const code = String(roomCodeRaw || "").trim().toUpperCase();
    const db = await getDb();
    const room = await db.collection("rooms").findOne({ roomCode: code });
    if (!room) return { ok: false, error: "Room not found. Check the 6-character code." };
    if (room.status === "finished") return { ok: false, error: "Room has finished." };

    const already = room.players.find((p) => String(p.userId) === user.id);
    if (already) return { ok: true, room: sanitizeRoomDoc(room) };

    if (room.status !== "waiting") return { ok: false, error: "Match already started." };
    if (room.players.length >= room.maxPlayers) return { ok: false, error: "Room is full." };

    const colors = getSeatColors(room.maxPlayers);
    const used = new Set(room.players.map((p) => p.color));
    const nextColor = colors.find((c) => !used.has(c)) || colors[room.players.length];

    const updated = await db.collection("rooms").findOneAndUpdate(
      { roomCode: code, status: "waiting" },
      {
        $push: {
          players: {
            userId: user.id,
            playerId: user.playerId,
            username: user.username,
            avatar: user.avatar || "crown",
            color: nextColor,
            isHost: false,
            isBot: false,
            aiDifficulty: null,
            ready: true,
            joinedAt: new Date(),
          },
        },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" }
    );
    return { ok: true, room: sanitizeRoomDoc(updated) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function syncRoomAction(roomCodeRaw) {
  try {
    await requireSessionFast();
    const db = await getDb();
    const doc = await db
      .collection("rooms")
      .findOne(
        { roomCode: String(roomCodeRaw || "").trim().toUpperCase() },
        { projection: { chatMessages: 0 } }
      );
    if (!doc) return { ok: false, error: "Room closed." };
    return { ok: true, room: sanitizeRoomDoc(doc) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function addBotToRoomAction(roomCodeRaw, difficulty = "medium") {
  try {
    const user = await requireUser();
    const code = String(roomCodeRaw || "").toUpperCase();
    const db = await getDb();
    const room = await db.collection("rooms").findOne({ roomCode: code });
    if (!room) return { ok: false, error: "Room not found." };
    if (String(room.hostId) !== user.id) return { ok: false, error: "Only host can add bots." };
    if (room.players.length >= room.maxPlayers) return { ok: false, error: "Room is full." };

    const colors = getSeatColors(room.maxPlayers);
    const used = new Set(room.players.map((p) => p.color));
    const nextColor = colors.find((c) => !used.has(c)) || "blue";
    const botNum = room.players.filter((p) => p.isBot).length + 1;

    const updated = await db.collection("rooms").findOneAndUpdate(
      { roomCode: code },
      {
        $push: {
          players: {
            userId: `bot_${code}_${Date.now().toString(36)}_${botNum}`,
            playerId: `AI-BOT${botNum}`,
            username: `Royal Bot ${botNum}`,
            avatar: "knight",
            color: nextColor,
            isHost: false,
            isBot: true,
            aiDifficulty: difficulty,
            ready: true,
            joinedAt: new Date(),
          },
        },
        $set: { updatedAt: new Date() },
      },
      { returnDocument: "after" }
    );
    return { ok: true, room: sanitizeRoomDoc(updated) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function leaveRoomAction(roomCodeRaw) {
  try {
    const user = await requireUser();
    const code = String(roomCodeRaw || "").toUpperCase();
    const db = await getDb();
    const room = await db.collection("rooms").findOne({ roomCode: code });
    if (!room) return { ok: true };

    const remaining = room.players.filter((p) => String(p.userId) !== user.id);
    const humans = remaining.filter((p) => !p.isBot);
    if (humans.length === 0 && room.status === "waiting") {
      await db.collection("rooms").deleteOne({ roomCode: code });
      return { ok: true };
    }

    let nextHostId = room.hostId;
    if (String(room.hostId) === user.id && humans.length > 0) {
      nextHostId = String(humans[0].userId);
      remaining.forEach((p) => {
        p.isHost = String(p.userId) === nextHostId;
      });
    }

    await db.collection("rooms").updateOne(
      { roomCode: code },
      { $set: { players: remaining, hostId: nextHostId, updatedAt: new Date() } }
    );
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function startRoomMatchAction(roomCodeRaw) {
  try {
    const user = await requireUser();
    const code = String(roomCodeRaw || "").toUpperCase();
    const db = await getDb();
    const room = await db.collection("rooms").findOne({ roomCode: code });
    if (!room) return { ok: false, error: "Room not found." };
    if (String(room.hostId) !== user.id) return { ok: false, error: "Only host can start." };
    if (room.players.length < 2) return { ok: false, error: "Need at least 2 players." };
    if (room.status === "playing" && room.matchId) return { ok: true, matchId: room.matchId };

    const matchId = genMatchId(room.mode === "private" ? "prv" : "onl");
    const colors = getSeatColors(room.players.length);
    const ordered = room.players.map((p, i) => ({ ...p, color: colors[i] }));
    const gameState = createInitialGameState(ordered, {
      matchId,
      mode: room.mode,
      variant: room.variant || "classic",
      turnTimeoutMs: 0,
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

    await recordGameEvent({
      matchId,
      seq: 0,
      type: "MATCH_START",
      payload: { mode: room.mode, roomCode: code },
      snapshot: gameState,
    });

    await db.collection("rooms").updateOne(
      { roomCode: code },
      { $set: { status: "playing", matchId, players: ordered, updatedAt: now } }
    );

    return { ok: true, matchId };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function quickMatchServerlessAction(queueKey = "quick") {
  try {
    const user = await requireUser();
    const db = await getDb();
    const maxPlayers = queueKey === "online4" ? 4 : 2;
    const mode = queueKey === "quick" ? "quick" : "online";

    // Look for an open waiting room of matching mode & size
    const waiting = await db.collection("rooms").findOne(
      {
        status: "waiting",
        mode,
        maxPlayers,
        "players.userId": { $ne: user.id },
      },
      { sort: { createdAt: 1 } }
    );

    if (waiting && waiting.players.length < maxPlayers) {
      const joined = await joinRoomAction(waiting.roomCode);
      if (joined.ok && joined.room.players.length >= maxPlayers) {
        // Auto-start full matched room!
        const room = joined.room;
        const matchId = genMatchId(mode === "quick" ? "qck" : "onl");
        const colors = getSeatColors(room.players.length);
        const ordered = room.players.map((p, i) => ({ ...p, color: colors[i] }));
        const gameState = createInitialGameState(ordered, { matchId, mode, turnTimeoutMs: 0 });
        const now = new Date();
        await db.collection("matches").insertOne({
          matchId,
          roomCode: room.roomCode,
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
        await db.collection("rooms").updateOne(
          { roomCode: room.roomCode },
          { $set: { status: "playing", matchId, players: ordered, updatedAt: now } }
        );
        return { ok: true, matched: true, matchId, roomCode: room.roomCode };
      }
      if (joined.ok) return { ok: true, matched: false, room: joined.room };
    }

    // Otherwise create a waiting matchmaking room
    const created = await createRoomAction({
      mode,
      maxPlayers,
      name: mode === "quick" ? "Quick Royal 1v1" : `Online ${maxPlayers}P Arena`,
    });
    if (!created.ok) return created;
    return { ok: true, matched: false, room: created.room };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function inviteFriendToRoomAction(roomCodeRaw, friendUserId) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const code = String(roomCodeRaw || "").toUpperCase();
    const now = new Date();
    await db.collection("notifications").insertOne({
      userId: String(friendUserId),
      type: "room_invite",
      title: "Private Ludo Invite",
      body: `${user.username} invited you to Room ${code}!`,
      data: { roomCode: code, fromUsername: user.username },
      read: false,
      createdAt: now,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function fetchLiveMatchStateAction(matchId) {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    const doc = await db.collection("matches").findOne(
      { matchId: String(matchId) },
      { projection: { gameState: 1, players: 1, ownerUserId: 1, recentReactions: 1, rematchMatchId: 1 } }
    );
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };
    const isPart =
      doc.players.some((p) => String(p.userId) === user.id) || doc.ownerUserId === user.id;
    if (!isPart) return { ok: false, error: "Unauthorized." };
    return {
      ok: true,
      state: doc.gameState,
      recentReactions: doc.recentReactions || [],
      rematchMatchId: doc.rematchMatchId || null,
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function sendMatchChatAction(matchId, message) {
  try {
    const user = await requireUser();
    const clean = sanitizeText(message, 120);
    if (!clean) return { ok: false, error: "Empty message." };
    const db = await getDb();
    const msg = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      message: clean,
      timestamp: Date.now(),
    };
    await db.collection("matches").updateOne(
      { matchId: String(matchId) },
      { $push: { chatMessages: { $each: [msg], $slice: -40 } } }
    );
    return { ok: true, msg };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function forfeitMatchServerAction(matchId) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const doc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };
    const res = forfeitPlayer(doc.gameState, user.id);
    if (!res.ok) return res;
    await db.collection("matches").updateOne(
      { matchId: String(matchId) },
      { $set: { status: res.state.status, gameState: res.state, winnerId: res.state.winnerId || null, rankings: res.state.rankings || [], updatedAt: new Date() } }
    );
    if (res.gameFinished) await recordCompletedMatch(res.state, { roomCode: doc.roomCode });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// Read-only Admin Spectator Polling Fallback for Serverless deployments
export async function fetchSpectatorMatchAction(matchId) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return { ok: false, error: "ADMIN_AUTH_REQUIRED" };

    const db = await getDb();
    const doc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };
    if (!canWatchMatch(admin, doc)) return { ok: false, error: "FORBIDDEN" };

    const [events, diceLogs] = await Promise.all([
      db.collection("game_events").find({ matchId: String(matchId) }).sort({ seq: -1 }).limit(40).toArray(),
      db.collection("dice_audit_logs").find({ matchId: String(matchId) }).sort({ seq: -1 }).limit(40).toArray(),
    ]);

    return {
      ok: true,
      state: doc.gameState,
      events: events.reverse().map((e) => ({
        seq: e.seq,
        type: e.type,
        actorName: e.actorName || "",
        color: e.color || null,
        payload: e.payload || {},
        createdAt: e.createdAt ? new Date(e.createdAt).toISOString() : null,
      })),
      diceLogs: diceLogs.reverse().map((d) => ({
        seq: d.seq,
        username: d.username,
        playerId: d.playerId,
        color: d.color,
        diceValue: d.diceValue,
        rngSource: d.rngSource,
        isTestRoom: Boolean(d.isTestRoom),
        setByAdminUsername: d.setByAdminUsername || null,
        verificationHash: d.verificationHash,
        createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
      })),
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
