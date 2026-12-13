// Real-Time Authoritative Multiplayer + Read-Only Admin Live Spectator Socket.IO Server
const { Server } = require("socket.io");
const { ObjectId } = require("mongodb");
const { getDb } = require("../lib/mongodb.js");
const {
  SESSION_COOKIE_NAME,
  parseCookieHeader,
  verifySessionToken,
} = require("../lib/auth-token.js");
const {
  ADMIN_COOKIE_NAME,
  verifyAdminSessionToken,
} = require("../lib/admin-token.js");
const { canWatchMatch } = require("../lib/admin-rbac.js");
const {
  applyTokenMove,
  createInitialGameState,
  forfeitPlayer,
  getActivePlayer,
  rollDiceForState,
} = require("../lib/game-engine.js");
const { chooseAIMove } = require("../lib/ai-player.js");
const { recordCompletedMatch } = require("../lib/leaderboard-service.js");
const {
  recordDiceAudit,
  recordGameEvent,
  recordSuspiciousAttempt,
} = require("../lib/game-audit.js");
const { checkRateLimit } = require("../lib/rate-limit.js");
const { sanitizeText } = require("../lib/validation.js");
const {
  addBotToRoom,
  createRoom,
  getRoomByCode,
  joinRoom,
  kickFromRoom,
  leaveRoom,
  listPublicWaitingRooms,
  startRoomMatch,
} = require("./room-manager.js");
const { MatchmakingService } = require("./matchmaking.js");

function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    path: "/socket.io",
    cors: {
      origin: true,
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 25000,
  });

  global._ludoRoyalIO = io;

  const matchmaking = new MatchmakingService();
  const userSockets = new Map(); // userId -> Set<socketId>
  const activeMatches = new Map(); // matchId -> { state, roomCode, isTestRoom, timer, botTimer, busy }
  const voiceChannels = new Map(); // channelKey -> Map<userId, { userId, username, avatar, muted, socketId }>

  function normalizeVoiceChannel(channelType, channelId) {
    const type = channelType === "room" ? "room" : channelType === "match" ? "match" : null;
    const rawId = String(channelId || "").trim();
    if (!type || !rawId || rawId.length > 80) return null;
    const id = type === "room" ? rawId.toUpperCase() : rawId;
    return { type, id, channelKey: `${type}:${id}` };
  }

  function getVoicePeerList(channelKey) {
    const map = voiceChannels.get(channelKey);
    if (!map) return [];
    return Array.from(map.values()).map((p) => ({
      userId: p.userId,
      username: p.username,
      avatar: p.avatar,
      muted: Boolean(p.muted),
    }));
  }

  async function verifyVoiceChannelMember(channel, userId) {
    const db = await getDb();
    if (channel.type === "room") {
      const room = await db.collection("rooms").findOne({ roomCode: channel.id });
      if (!room) return false;
      return (room.players || []).some((p) => String(p.userId) === String(userId));
    }
    const entry = await loadMatchEntry(channel.id);
    if (!entry) return false;
    return (entry.state.players || []).some((p) => String(p.userId) === String(userId));
  }

  function leaveVoiceChannel(socket, channelKeyOverride) {
    const key = channelKeyOverride || socket.voiceChannelKey;
    if (!key) return;
    const map = voiceChannels.get(key);
    if (map && socket.user) {
      const existing = map.get(String(socket.user.userId));
      if (existing && existing.socketId === socket.id) {
        map.delete(String(socket.user.userId));
        if (map.size === 0) voiceChannels.delete(key);
        io.to(`voice:${key}`).emit("voice:peer_left", {
          channelKey: key,
          userId: String(socket.user.userId),
        });
        io.to(`voice:${key}`).emit("voice:peers", {
          channelKey: key,
          peers: getVoicePeerList(key),
        });
        io.to(key).emit("voice:peers", {
          channelKey: key,
          peers: getVoicePeerList(key),
        });
      }
    }
    socket.leave(`voice:${key}`);
    if (socket.voiceChannelKey === key) socket.voiceChannelKey = null;
  }

  function clearMatchTimers(entry) {
    if (!entry) return;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
    }
    if (entry.botTimer) {
      clearTimeout(entry.botTimer);
      entry.botTimer = null;
    }
  }

  async function loadMatchEntry(matchId) {
    if (activeMatches.has(matchId)) {
      return activeMatches.get(matchId);
    }
    const db = await getDb();
    const doc = await db.collection("matches").findOne({ matchId });
    if (!doc || !doc.gameState) return null;

    const entry = {
      matchId,
      roomCode: doc.roomCode || null,
      isTestRoom: Boolean(doc.isTestRoom || doc.gameState.isTestRoom),
      state: doc.gameState,
      timer: null,
      botTimer: null,
      busy: false,
    };
    activeMatches.set(matchId, entry);
    return entry;
  }

  async function persistMatchState(entry) {
    const db = await getDb();
    const state = entry.state;
    await db.collection("matches").updateOne(
      { matchId: entry.matchId },
      {
        $set: {
          status: state.status,
          gameState: state,
          winnerId: state.winnerId || null,
          rankings: state.rankings || [],
          turnCount: state.turnNumber || 0,
          pauseReason: state.pauseReason || null,
          cancelReason: state.cancelReason || null,
          updatedAt: new Date(),
        },
      }
    );

    if (state.status === "finished") {
      clearMatchTimers(entry);
      await recordCompletedMatch(state, { roomCode: entry.roomCode });
    } else if (state.status === "cancelled" || state.status === "paused") {
      clearMatchTimers(entry);
    }
  }

  function broadcastMatchState(entry) {
    const payload = {
      matchId: entry.matchId,
      state: entry.state,
      serverTime: Date.now(),
    };
    io.to(`match:${entry.matchId}`).emit("match:state", payload);
    io.to(`spectator:${entry.matchId}`).emit("spectator:state", payload);
    io.to("admin:live_feed").emit("admin:match_pulse", {
      matchId: entry.matchId,
      status: entry.state.status,
      turnIndex: entry.state.turnIndex,
      diceValue: entry.state.diceValue,
      turnNumber: entry.state.turnNumber,
    });
  }

  async function logRollArtifacts(entry, activePlayer, rolled) {
    await Promise.all([
      recordDiceAudit({
        matchId: entry.matchId,
        seq: entry.state.moveSeq,
        userId: activePlayer.userId,
        playerId: activePlayer.playerId,
        username: activePlayer.username,
        color: activePlayer.color,
        diceValue: rolled.diceValue,
        rngSource: rolled.rngSource || "crypto.randomInt",
        isTestRoom: Boolean(entry.state.isTestRoom),
        setByAdminId: rolled.setByAdminId || null,
        setByAdminUsername: rolled.setByAdminUsername || null,
      }),
      recordGameEvent({
        matchId: entry.matchId,
        seq: entry.state.moveSeq,
        type: entry.state.lastEvent?.type || "DICE_ROLLED",
        actorId: activePlayer.userId,
        actorName: activePlayer.username,
        color: activePlayer.color,
        payload: {
          diceValue: rolled.diceValue,
          rngSource: rolled.rngSource,
          autoPassed: rolled.autoPassed,
          message: entry.state.lastEvent?.message,
        },
        snapshot: entry.state,
      }),
    ]);
  }

  async function logMoveArtifacts(entry, activePlayer, tokenIndex, moved) {
    await recordGameEvent({
      matchId: entry.matchId,
      seq: entry.state.moveSeq,
      type: entry.state.lastEvent?.type || "TOKEN_MOVED",
      actorId: activePlayer.userId,
      actorName: activePlayer.username,
      color: activePlayer.color,
      payload: {
        tokenIndex,
        diceValue: entry.state.diceValue,
        captured: moved.captured || [],
        reachedHome: Boolean(moved.reachedHome),
        gameFinished: Boolean(moved.gameFinished),
        message: entry.state.lastEvent?.message,
      },
      snapshot: entry.state,
    });
  }

  function scheduleTurnAutomation(entry) {
    clearMatchTimers(entry);
    const state = entry.state;
    if (!state || state.status !== "active") return;

    const active = getActivePlayer(state);
    if (!active) return;

    // 1. AI Bot automation
    if (active.isBot) {
      entry.botTimer = setTimeout(async () => {
        if (entry.busy || entry.state.status !== "active") return;
        entry.busy = true;
        try {
          const current = getActivePlayer(entry.state);
          if (!current || !current.isBot) return;

          if (entry.state.phase === "ROLL") {
            const rolled = rollDiceForState(entry.state, current.userId);
            if (rolled.ok) {
              entry.state = rolled.state;
              await persistMatchState(entry);
              await logRollArtifacts(entry, current, rolled);
              broadcastMatchState(entry);
            }
          } else if (entry.state.phase === "MOVE") {
            const pick = chooseAIMove(entry.state, current.aiDifficulty || "medium");
            if (pick !== null && pick !== undefined) {
              const moved = applyTokenMove(entry.state, current.userId, pick);
              if (moved.ok) {
                entry.state = moved.state;
                await persistMatchState(entry);
                await logMoveArtifacts(entry, current, pick, moved);
                broadcastMatchState(entry);
              }
            }
          }
        } catch (err) {
          console.error("[Socket AI Error]", err.message);
        } finally {
          entry.busy = false;
          scheduleTurnAutomation(entry);
        }
      }, entry.state.phase === "ROLL" ? 950 : 850);
      return;
    }

    // 2. Online turn timeout (disabled in custom test rooms so admins can inspect freely)
    if (["online", "private", "quick"].includes(state.mode) && !state.isTestRoom) {
      const waitMs = Math.max(2500, (state.turnDeadline || Date.now() + 30000) - Date.now());
      entry.timer = setTimeout(async () => {
        if (entry.busy || entry.state.status !== "active") return;
        entry.busy = true;
        try {
          const current = getActivePlayer(entry.state);
          if (!current) return;

          if (entry.state.phase === "ROLL") {
            const rolled = rollDiceForState(entry.state, current.userId, { bypassActorCheck: true });
            if (rolled.ok) {
              entry.state = rolled.state;
              entry.state.lastEvent = {
                ...entry.state.lastEvent,
                message: `Time up! Auto-rolled ${rolled.diceValue} for ${current.username}.`,
              };
              await persistMatchState(entry);
              await logRollArtifacts(entry, current, rolled);
              broadcastMatchState(entry);
            }
          } else if (entry.state.phase === "MOVE" && entry.state.validMoves.length > 0) {
            const autoToken = entry.state.validMoves[0];
            const moved = applyTokenMove(entry.state, current.userId, autoToken, {
              bypassActorCheck: true,
            });
            if (moved.ok) {
              entry.state = moved.state;
              entry.state.lastEvent = {
                ...entry.state.lastEvent,
                message: `Time up! Auto-moved for ${current.username}.`,
              };
              await persistMatchState(entry);
              await logMoveArtifacts(entry, current, autoToken, moved);
              broadcastMatchState(entry);
            }
          }
        } catch (err) {
          console.error("[Socket Turn Timeout Error]", err.message);
        } finally {
          entry.busy = false;
          scheduleTurnAutomation(entry);
        }
      }, waitMs);
    }
  }

  // ---------- Live Admin Moderation Hooks (Invoked by Verified Admin Server Actions) ----------
  global._ludoRoyalControl = {
    async pauseMatch(matchId, reason, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (entry.state.status !== "active") return { ok: false, error: "Match is not active." };
      clearMatchTimers(entry);
      entry.state.status = "paused";
      entry.state.pauseReason = reason || "Paused by Admin";
      entry.state.moveSeq += 1;
      entry.state.lastEvent = {
        type: "ADMIN_PAUSED",
        actorId: admin.id,
        actorName: admin.username,
        message: `Match paused by Admin (${entry.state.pauseReason}).`,
        timestamp: Date.now(),
      };
      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_PAUSED",
        actorId: admin.id,
        actorName: admin.username,
        payload: { reason: entry.state.pauseReason },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true };
    },

    async resumeMatch(matchId, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (entry.state.status !== "paused") return { ok: false, error: "Match is not paused." };
      entry.state.status = "active";
      entry.state.pauseReason = null;
      entry.state.turnDeadline = entry.state.turnTimeoutMs ? Date.now() + entry.state.turnTimeoutMs : null;
      entry.state.moveSeq += 1;
      entry.state.lastEvent = {
        type: "ADMIN_RESUMED",
        actorId: admin.id,
        actorName: admin.username,
        message: "Match resumed by Admin.",
        timestamp: Date.now(),
      };
      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_RESUMED",
        actorId: admin.id,
        actorName: admin.username,
        payload: {},
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      scheduleTurnAutomation(entry);
      return { ok: true };
    },

    async cancelMatch(matchId, reason, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      clearMatchTimers(entry);
      entry.state.status = "cancelled";
      entry.state.phase = "FINISHED";
      entry.state.cancelReason = reason || "Cancelled by Admin";
      entry.state.finishedAt = Date.now();
      entry.state.moveSeq += 1;
      entry.state.lastEvent = {
        type: "ADMIN_CANCELLED",
        actorId: admin.id,
        actorName: admin.username,
        message: `Match cancelled by Admin: ${entry.state.cancelReason}`,
        timestamp: Date.now(),
      };
      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_CANCELLED",
        actorId: admin.id,
        actorName: admin.username,
        payload: { reason: entry.state.cancelReason },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true };
    },

    async disconnectPlayer(matchId, targetUserId, reason, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      const player = entry.state.players.find((p) => String(p.userId) === String(targetUserId));
      if (!player) return { ok: false, error: "Player not found in match." };

      player.isConnected = false;
      entry.state.moveSeq += 1;
      entry.state.lastEvent = {
        type: "ADMIN_DISCONNECT_PLAYER",
        actorId: admin.id,
        actorName: admin.username,
        message: `${player.username} was disconnected by Admin (${reason || "moderation"}).`,
        timestamp: Date.now(),
      };

      const socks = userSockets.get(String(targetUserId));
      if (socks) {
        for (const sid of socks) {
          const s = io.sockets.sockets.get(sid);
          if (s) {
            s.emit("match:kicked_by_admin", { matchId, reason: reason || "Disconnected by moderator" });
            s.leave(`match:${matchId}`);
          }
        }
      }

      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_DISCONNECT_PLAYER",
        actorId: admin.id,
        actorName: admin.username,
        payload: { targetUserId, targetUsername: player.username, reason },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true };
    },

    async setTestRoomDice(matchId, { targetUserId, diceValue, admin }) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };

      // STRICT FAIRNESS GUARD: NEVER allow dice override on public/non-test matches!
      if (!entry.state.isTestRoom || !entry.state.testMode) {
        return {
          ok: false,
          error: "FORBIDDEN: Dice overrides are strictly blocked on public matches. Only designated TEST MODE rooms support test dice.",
        };
      }

      const val = Number(diceValue);
      if (!Number.isInteger(val) || val < 1 || val > 6) {
        return { ok: false, error: "Dice value must be an integer between 1 and 6." };
      }

      entry.state.queuedTestDice = {
        targetUserId: targetUserId ? String(targetUserId) : null,
        value: val,
        adminId: admin.id,
        adminUsername: admin.username,
        setAt: Date.now(),
      };
      entry.state.moveSeq = (entry.state.moveSeq || 0) + 1;
      entry.state.lastEvent = {
        ...entry.state.lastEvent,
        message: `[TEST MODE] Next dice queued as ${val} by ${admin.username}.`,
        timestamp: Date.now(),
      };

      await persistMatchState(entry);
      broadcastMatchState(entry);
      return { ok: true, state: entry.state };
    },

    async enableAdminBoardControl(matchId, reason, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (!["active", "paused"].includes(entry.state.status)) {
        return { ok: false, error: "Match is already finished or cancelled." };
      }

      clearMatchTimers(entry);
      entry.isTestRoom = true;
      entry.state.isTestRoom = true;
      entry.state.testMode = true;
      entry.state.turnDeadline = null;
      entry.state.moveSeq = (entry.state.moveSeq || 0) + 1;
      entry.state.lastEvent = {
        type: "ADMIN_BOARD_CONTROL_ENABLED",
        actorId: admin.id,
        actorName: admin.username,
        message: `[TEST MODE] Admin Board Control enabled by ${admin.username} (non-competitive).`,
        timestamp: Date.now(),
      };

      const db = await getDb();
      await db.collection("matches").updateOne(
        { matchId: entry.matchId },
        { $set: { isTestRoom: true, gameState: entry.state, updatedAt: new Date() } }
      );
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_BOARD_CONTROL_ENABLED",
        actorId: admin.id,
        actorName: admin.username,
        payload: { reason: reason || "Super Admin board control" },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true, state: entry.state };
    },

    async setTokenPosition(matchId, { targetUserId, tokenIndex, newPos, admin }) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (!entry.state.isTestRoom || !entry.state.testMode) {
        return { ok: false, error: "Enable Test / Board Control Mode first." };
      }

      const player = entry.state.players.find((p) => String(p.userId) === String(targetUserId));
      if (!player) return { ok: false, error: "Player not found." };

      const tIdx = Number(tokenIndex);
      const pos = Number(newPos);
      if (!Number.isInteger(tIdx) || tIdx < 0 || tIdx > 3) {
        return { ok: false, error: "Token index must be 0 to 3." };
      }
      if (!Number.isInteger(pos) || pos < -1 || pos > 56) {
        return { ok: false, error: "Position must be between -1 (Yard) and 56 (Home)." };
      }

      const prevPos = player.tokens[tIdx];
      player.tokens[tIdx] = pos;
      player.finishedCount = player.tokens.filter((x) => x === 56).length;
      entry.state.moveSeq = (entry.state.moveSeq || 0) + 1;
      entry.state.lastEvent = {
        type: "ADMIN_SET_TOKEN_POS",
        actorId: admin.id,
        actorName: admin.username,
        color: player.color,
        tokenIndex: tIdx,
        fromPos: prevPos,
        toPos: pos,
        message: `[ADMIN CONTROL] Moved ${player.username}'s Token #${tIdx + 1} from ${prevPos} → ${pos}.`,
        timestamp: Date.now(),
      };

      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_SET_TOKEN_POS",
        actorId: admin.id,
        actorName: admin.username,
        color: player.color,
        payload: { targetUserId, tokenIndex: tIdx, fromPos: prevPos, toPos: pos },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true, state: entry.state };
    },

    async setActiveTurn(matchId, { targetUserId, admin }) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (!entry.state.isTestRoom || !entry.state.testMode) {
        return { ok: false, error: "Enable Test / Board Control Mode first." };
      }

      const pIdx = entry.state.players.findIndex((p) => String(p.userId) === String(targetUserId));
      if (pIdx === -1) return { ok: false, error: "Player not found." };

      entry.state.turnIndex = pIdx;
      entry.state.phase = "ROLL";
      entry.state.validMoves = [];
      entry.state.consecutiveSixes = 0;
      entry.state.moveSeq = (entry.state.moveSeq || 0) + 1;
      entry.state.lastEvent = {
        type: "ADMIN_SET_TURN",
        actorId: admin.id,
        actorName: admin.username,
        color: entry.state.players[pIdx].color,
        message: `[ADMIN CONTROL] Active turn switched to ${entry.state.players[pIdx].username}.`,
        timestamp: Date.now(),
      };

      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: entry.state.moveSeq,
        type: "ADMIN_SET_TURN",
        actorId: admin.id,
        actorName: admin.username,
        color: entry.state.players[pIdx].color,
        payload: { targetUserId },
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true, state: entry.state };
    },

    async resetTestMatch(matchId, admin) {
      const entry = await loadMatchEntry(matchId);
      if (!entry) return { ok: false, error: "Match not found." };
      if (!entry.state.isTestRoom) {
        return { ok: false, error: "Only custom TEST MODE rooms can be reset." };
      }
      clearMatchTimers(entry);
      entry.state = createInitialGameState(entry.state.players, {
        matchId: entry.matchId,
        mode: "test",
        isTestRoom: true,
        turnTimeoutMs: 0,
      });
      entry.state.lastEvent = {
        type: "TEST_RESET",
        actorId: admin.id,
        actorName: admin.username,
        message: `[TEST MODE] Match reset by ${admin.username}.`,
        timestamp: Date.now(),
      };
      await persistMatchState(entry);
      await recordGameEvent({
        matchId,
        seq: 0,
        type: "TEST_RESET",
        actorId: admin.id,
        actorName: admin.username,
        payload: {},
        snapshot: entry.state,
      });
      broadcastMatchState(entry);
      return { ok: true };
    },
  };

  // ---------- Dual Socket Authentication Middleware (Player OR Admin Spectator) ----------
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie || "");
      const mode = socket.handshake.auth?.mode || "player";

      if (mode === "admin_spectator") {
        const adminToken = cookies[ADMIN_COOKIE_NAME] || socket.handshake.auth?.adminToken;
        const adminPayload = verifyAdminSessionToken(adminToken);
        if (!adminPayload || !ObjectId.isValid(adminPayload.adminId)) {
          return next(new Error("ADMIN_AUTH_REQUIRED"));
        }
        const db = await getDb();
        const adminDoc = await db
          .collection("admin_users")
          .findOne({ _id: new ObjectId(adminPayload.adminId) });
        if (!adminDoc || adminDoc.active === false) {
          return next(new Error("ADMIN_DISABLED"));
        }
        socket.isSpectator = true;
        socket.adminUser = {
          id: String(adminDoc._id),
          username: adminDoc.username,
          roleKey: adminDoc.roleKey,
        };
        return next();
      }

      const token = cookies[SESSION_COOKIE_NAME] || socket.handshake.auth?.token;
      const payload = verifySessionToken(token);
      if (!payload || !ObjectId.isValid(payload.userId)) {
        return next(new Error("AUTH_REQUIRED"));
      }

      const db = await getDb();
      const userDoc = await db.collection("users").findOne({ _id: new ObjectId(payload.userId) });
      if (!userDoc || userDoc.isBanned) {
        return next(new Error("ACCOUNT_DISABLED"));
      }

      socket.isSpectator = false;
      socket.user = {
        userId: String(userDoc._id),
        playerId: userDoc.playerId,
        username: userDoc.username,
        avatar: userDoc.avatar || "crown",
        role: userDoc.role || "player",
        isGuest: Boolean(userDoc.isGuest),
      };
      return next();
    } catch {
      return next(new Error("AUTH_FAILED"));
    }
  });

  // ---------- Socket Connection Lifecycle ----------
  io.on("connection", async (socket) => {
    // ===== READ-ONLY ADMIN SPECTATOR SOCKET =====
    if (socket.isSpectator) {
      const admin = socket.adminUser;

      socket.on("admin:subscribe_live", (_payload, cb) => {
        socket.join("admin:live_feed");
        cb?.({ ok: true });
      });

      socket.on("admin:watch_match", async ({ matchId } = {}, cb) => {
        try {
          const entry = await loadMatchEntry(matchId);
          if (!entry) return cb?.({ ok: false, error: "Match not found." });

          if (!canWatchMatch(admin, { isTestRoom: entry.isTestRoom })) {
            return cb?.({
              ok: false,
              error: "FORBIDDEN: Your admin role is not permitted to watch this match.",
            });
          }

          socket.join(`spectator:${matchId}`);
          const db = await getDb();
          const [events, diceLogs] = await Promise.all([
            db.collection("game_events").find({ matchId }).sort({ seq: -1 }).limit(40).toArray(),
            db.collection("dice_audit_logs").find({ matchId }).sort({ seq: -1 }).limit(40).toArray(),
          ]);

          cb?.({
            ok: true,
            readOnly: true,
            state: entry.state,
            events: events.reverse().map((e) => ({
              seq: e.seq,
              type: e.type,
              actorName: e.actorName,
              color: e.color,
              payload: e.payload,
              createdAt: e.createdAt,
            })),
            diceLogs: diceLogs.reverse().map((d) => ({
              seq: d.seq,
              username: d.username,
              playerId: d.playerId,
              color: d.color,
              diceValue: d.diceValue,
              rngSource: d.rngSource,
              isTestRoom: d.isTestRoom,
              setByAdminUsername: d.setByAdminUsername,
              verificationHash: d.verificationHash,
              createdAt: d.createdAt,
            })),
          });
        } catch (err) {
          cb?.({ ok: false, error: err.message });
        }
      });

      // STRICT READ-ONLY GUARD: Reject any gameplay mutating event from spectator sockets!
      socket.on("match:roll", (_p, cb) =>
        cb?.({ ok: false, error: "READ_ONLY_SPECTATOR: Spectators cannot roll dice." })
      );
      socket.on("match:move", (_p, cb) =>
        cb?.({ ok: false, error: "READ_ONLY_SPECTATOR: Spectators cannot move tokens." })
      );
      return;
    }

    // ===== PLAYER SOCKET =====
    const user = socket.user;
    socket.join(`user:${user.userId}`);

    if (!userSockets.has(user.userId)) {
      userSockets.set(user.userId, new Set());
    }
    userSockets.get(user.userId).add(socket.id);

    try {
      const db = await getDb();
      await db.collection("users").updateOne(
        { _id: new ObjectId(user.userId) },
        { $set: { isOnline: true, lastSeen: new Date() } }
      );
    } catch {
      // Non-blocking
    }

    socket.emit("session:ready", {
      user,
      queues: matchmaking.getQueueSnapshot(),
    });

    // ---------- Lobby & Matchmaking ----------
    socket.on("lobby:subscribe", async (cb) => {
      socket.join("lobby:public");
      try {
        const rooms = await listPublicWaitingRooms();
        cb?.({ ok: true, rooms, queues: matchmaking.getQueueSnapshot() });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("matchmaking:join", async ({ queueKey = "quick" } = {}, cb) => {
      const rl = checkRateLimit(`mm:${user.userId}`, 20, 60_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Too many matchmaking requests. Please wait." });

      try {
        const result = await matchmaking.enqueue(queueKey, user, socket.id);
        io.to("lobby:public").emit("matchmaking:queues", matchmaking.getQueueSnapshot());

        if (!result.matched) {
          return cb?.({
            ok: true,
            matched: false,
            queueKey: result.queueKey,
            waitingCount: result.waitingCount,
            required: result.required,
          });
        }

        const entry = {
          matchId: result.matchId,
          roomCode: result.roomCode,
          isTestRoom: false,
          state: result.gameState,
          timer: null,
          botTimer: null,
          busy: false,
        };
        activeMatches.set(result.matchId, entry);
        await recordGameEvent({
          matchId: result.matchId,
          seq: 0,
          type: "MATCH_START",
          payload: { mode: result.mode },
          snapshot: result.gameState,
        });
        scheduleTurnAutomation(entry);

        for (const p of result.picked) {
          io.to(`user:${p.user.userId}`).emit("matchmaking:matched", {
            matchId: result.matchId,
            roomCode: result.roomCode,
            mode: result.mode,
          });
        }

        cb?.({ ok: true, matched: true, matchId: result.matchId, roomCode: result.roomCode });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("matchmaking:cancel", (_payload, cb) => {
      matchmaking.removePlayer(user.userId);
      io.to("lobby:public").emit("matchmaking:queues", matchmaking.getQueueSnapshot());
      cb?.({ ok: true });
    });

    // ---------- Private & Public Rooms ----------
    socket.on("room:create", async ({ mode = "private", maxPlayers = 4, name = "", variant = "classic" } = {}, cb) => {
      const rl = checkRateLimit(`room_create:${user.userId}`, 12, 60_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Rate limit exceeded. Wait a moment." });

      try {
        const cleanMode = mode === "online" ? "online" : "private";
        const room = await createRoom({
          host: user,
          mode: cleanMode,
          maxPlayers,
          name: sanitizeText(name, 40),
          variant,
        });
        socket.join(`room:${room.roomCode}`);
        socket.currentRoomCode = room.roomCode;

        if (cleanMode === "online") {
          const rooms = await listPublicWaitingRooms();
          io.to("lobby:public").emit("lobby:rooms", rooms);
        }
        cb?.({ ok: true, room });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:join", async ({ roomCode } = {}, cb) => {
      const rl = checkRateLimit(`room_join:${user.userId}`, 25, 60_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Too many join attempts." });

      try {
        const res = await joinRoom({ roomCode, user });
        if (!res.ok) return cb?.(res);

        socket.join(`room:${res.room.roomCode}`);
        socket.currentRoomCode = res.room.roomCode;
        io.to(`room:${res.room.roomCode}`).emit("room:updated", res.room);

        if (res.room.mode === "online") {
          const rooms = await listPublicWaitingRooms();
          io.to("lobby:public").emit("lobby:rooms", rooms);
        }
        cb?.({ ok: true, room: res.room });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:sync", async ({ roomCode } = {}, cb) => {
      try {
        const room = await getRoomByCode(roomCode);
        if (!room) return cb?.({ ok: false, error: "Room not found." });
        socket.join(`room:${room.roomCode}`);
        socket.currentRoomCode = room.roomCode;
        cb?.({ ok: true, room });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:add_bot", async ({ roomCode, difficulty = "medium" } = {}, cb) => {
      try {
        const res = await addBotToRoom({ roomCode, hostUserId: user.userId, difficulty });
        if (!res.ok) return cb?.(res);
        io.to(`room:${res.room.roomCode}`).emit("room:updated", res.room);
        cb?.({ ok: true, room: res.room });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:kick", async ({ roomCode, targetUserId } = {}, cb) => {
      try {
        const res = await kickFromRoom({ roomCode, hostUserId: user.userId, targetUserId });
        if (!res.ok) return cb?.(res);
        io.to(`user:${targetUserId}`).emit("room:kicked", { roomCode });
        if (res.room) {
          io.to(`room:${res.room.roomCode}`).emit("room:updated", res.room);
        }
        cb?.({ ok: true, room: res.room });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:leave", async ({ roomCode } = {}, cb) => {
      try {
        const code = roomCode || socket.currentRoomCode;
        if (!code) return cb?.({ ok: true });
        leaveVoiceChannel(socket, `room:${String(code).toUpperCase()}`);
        socket.leave(`room:${code}`);
        socket.currentRoomCode = null;
        const res = await leaveRoom({ roomCode: code, userId: user.userId });
        if (res.ok && res.room) {
          io.to(`room:${res.room.roomCode}`).emit("room:updated", res.room);
        }
        const rooms = await listPublicWaitingRooms();
        io.to("lobby:public").emit("lobby:rooms", rooms);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:invite_friend", async ({ roomCode, friendUserId } = {}, cb) => {
      const rl = checkRateLimit(`invite:${user.userId}`, 15, 60_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Too many invites sent." });

      try {
        const room = await getRoomByCode(roomCode);
        if (!room || room.status !== "waiting") {
          return cb?.({ ok: false, error: "Room is no longer open." });
        }
        const db = await getDb();
        const notif = {
          userId: String(friendUserId),
          type: "room_invite",
          title: "Private Ludo Invite",
          body: `${user.username} invited you to Room ${room.roomCode}!`,
          data: { roomCode: room.roomCode, fromUsername: user.username },
          read: false,
          createdAt: new Date(),
        };
        const inserted = await db.collection("notifications").insertOne(notif);
        io.to(`user:${friendUserId}`).emit("notification:new", {
          ...notif,
          id: String(inserted.insertedId),
          createdAt: notif.createdAt.toISOString(),
        });
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("room:start", async ({ roomCode } = {}, cb) => {
      try {
        const res = await startRoomMatch({ roomCode, hostUserId: user.userId });
        if (!res.ok) return cb?.(res);

        const entry = {
          matchId: res.matchId,
          roomCode: res.room.roomCode,
          isTestRoom: Boolean(res.gameState.isTestRoom),
          state: res.gameState,
          timer: null,
          botTimer: null,
          busy: false,
        };
        activeMatches.set(res.matchId, entry);
        await recordGameEvent({
          matchId: res.matchId,
          seq: 0,
          type: "MATCH_START",
          payload: { mode: res.room.mode, roomCode: res.room.roomCode },
          snapshot: res.gameState,
        });
        scheduleTurnAutomation(entry);

        io.to(`room:${res.room.roomCode}`).emit("room:started", {
          matchId: res.matchId,
          room: res.room,
        });

        const rooms = await listPublicWaitingRooms();
        io.to("lobby:public").emit("lobby:rooms", rooms);

        cb?.({ ok: true, matchId: res.matchId });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    // ---------- Authoritative Live Match Events ----------
    socket.on("match:join", async ({ matchId } = {}, cb) => {
      try {
        const entry = await loadMatchEntry(matchId);
        if (!entry) return cb?.({ ok: false, error: "Match not found." });

        const player = entry.state.players.find((p) => String(p.userId) === String(user.userId));
        if (!player && user.role !== "admin") {
          return cb?.({ ok: false, error: "You are not a participant in this match." });
        }

        socket.join(`match:${matchId}`);
        socket.currentMatchId = matchId;

        if (player) {
          player.isConnected = true;
          await persistMatchState(entry);
          broadcastMatchState(entry);
        }

        scheduleTurnAutomation(entry);
        cb?.({ ok: true, state: entry.state, serverTime: Date.now() });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("match:roll", async ({ matchId } = {}, cb) => {
      const rl = checkRateLimit(`roll:${user.userId}`, 40, 30_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Slow down! Too many roll requests." });

      try {
        const entry = await loadMatchEntry(matchId);
        if (!entry) return cb?.({ ok: false, error: "Match not found." });
        if (entry.busy) return cb?.({ ok: false, error: "Turn is already processing." });

        entry.busy = true;
        try {
          const isLocal = entry.state.mode === "local";
          const isParticipant = entry.state.players.some(
            (p) => String(p.userId) === String(user.userId)
          );
          if (!isParticipant) {
            await recordSuspiciousAttempt({
              userId: user.userId,
              username: user.username,
              matchId,
              reason: "Unauthorized roll attempt",
            });
            return cb?.({ ok: false, error: "Not authorized for this match." });
          }

          const activeBefore = getActivePlayer(entry.state);
          const rolled = rollDiceForState(entry.state, user.userId, {
            bypassActorCheck: isLocal || entry.state.isTestRoom,
          });
          if (!rolled.ok) {
            await recordSuspiciousAttempt({
              userId: user.userId,
              username: user.username,
              matchId,
              reason: rolled.error,
            });
            return cb?.({ ok: false, error: rolled.error });
          }

          entry.state = rolled.state;
          await persistMatchState(entry);
          await logRollArtifacts(entry, activeBefore, rolled);
          broadcastMatchState(entry);
          scheduleTurnAutomation(entry);

          cb?.({ ok: true, diceValue: rolled.diceValue, autoPassed: rolled.autoPassed });
        } finally {
          entry.busy = false;
        }
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("match:move", async ({ matchId, tokenIndex } = {}, cb) => {
      const rl = checkRateLimit(`move:${user.userId}`, 50, 30_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Too many move requests." });

      try {
        const entry = await loadMatchEntry(matchId);
        if (!entry) return cb?.({ ok: false, error: "Match not found." });
        if (entry.busy) return cb?.({ ok: false, error: "Move is already processing." });

        entry.busy = true;
        try {
          const isLocal = entry.state.mode === "local";
          const isParticipant = entry.state.players.some(
            (p) => String(p.userId) === String(user.userId)
          );
          if (!isParticipant) {
            await recordSuspiciousAttempt({
              userId: user.userId,
              username: user.username,
              matchId,
              reason: "Unauthorized move attempt",
            });
            return cb?.({ ok: false, error: "Not authorized for this match." });
          }

          const activeBefore = getActivePlayer(entry.state);
          const moved = applyTokenMove(entry.state, user.userId, tokenIndex, {
            bypassActorCheck: isLocal || entry.state.isTestRoom,
          });
          if (!moved.ok) {
            await recordSuspiciousAttempt({
              userId: user.userId,
              username: user.username,
              matchId,
              reason: moved.error,
            });
            return cb?.({ ok: false, error: moved.error });
          }

          entry.state = moved.state;
          await persistMatchState(entry);
          await logMoveArtifacts(entry, activeBefore, tokenIndex, moved);
          broadcastMatchState(entry);
          scheduleTurnAutomation(entry);

          cb?.({
            ok: true,
            captured: moved.captured,
            reachedHome: moved.reachedHome,
            gameFinished: moved.gameFinished,
          });
        } finally {
          entry.busy = false;
        }
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("match:forfeit", async ({ matchId } = {}, cb) => {
      try {
        const entry = await loadMatchEntry(matchId);
        if (!entry) return cb?.({ ok: false, error: "Match not found." });
        const res = forfeitPlayer(entry.state, user.userId);
        if (!res.ok) return cb?.({ ok: false, error: res.error });
        entry.state = res.state;
        await persistMatchState(entry);
        broadcastMatchState(entry);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("match:chat", async ({ matchId, message } = {}, cb) => {
      const rl = checkRateLimit(`chat:${user.userId}`, 15, 20_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Chat cooldown active." });

      const clean = sanitizeText(message, 160);
      if (!clean) return cb?.({ ok: false, error: "Empty message." });

      const chatMsg = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: String(user.userId),
        username: user.username,
        avatar: user.avatar,
        message: clean,
        timestamp: Date.now(),
      };
      io.to(`match:${matchId}`).emit("match:chat_message", chatMsg);
      io.to(`spectator:${matchId}`).emit("match:chat_message", chatMsg);
      try {
        const db = await getDb();
        await db.collection("matches").updateOne(
          { matchId: String(matchId) },
          { $push: { chatMessages: { $each: [chatMsg], $slice: -50 } } }
        );
      } catch {
        // Non-fatal persistence
      }
      cb?.({ ok: true, msg: chatMsg });
    });

    socket.on("match:reaction", async ({ matchId, emoji, targetUsername = "" } = {}, cb) => {
      const rl = checkRateLimit(`react:${user.userId}`, 15, 15_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Slow down with reactions!" });

      const allowed = new Set(["😂", "🔥", "👑", "👏", "🍅", "😱", "🎲", "❤️"]);
      if (!allowed.has(String(emoji))) return cb?.({ ok: false, error: "Invalid emoji." });

      const reaction = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: String(user.userId),
        username: user.username,
        emoji: String(emoji),
        targetUsername: sanitizeText(targetUsername, 24) || "",
        timestamp: Date.now(),
      };
      io.to(`match:${matchId}`).emit("match:reaction_burst", reaction);
      io.to(`spectator:${matchId}`).emit("match:reaction_burst", reaction);
      cb?.({ ok: true, reaction });
    });

    socket.on("room:chat", async ({ roomCode, message } = {}, cb) => {
      const rl = checkRateLimit(`roomchat:${user.userId}`, 15, 20_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Chat cooldown active." });

      const code = String(roomCode || "").trim().toUpperCase();
      const clean = sanitizeText(message, 160);
      if (!code || !clean) return cb?.({ ok: false, error: "Empty message." });

      try {
        const allowed = await verifyVoiceChannelMember(
          { type: "room", id: code, channelKey: `room:${code}` },
          user.userId
        );
        if (!allowed) return cb?.({ ok: false, error: "You are not in this room." });

        const chatMsg = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          userId: String(user.userId),
          username: user.username,
          avatar: user.avatar,
          message: clean,
          timestamp: Date.now(),
        };
        io.to(`room:${code}`).emit("room:chat_message", chatMsg);
        const db = await getDb();
        await db.collection("rooms").updateOne(
          { roomCode: code },
          { $push: { chatMessages: { $each: [chatMsg], $slice: -50 } } }
        );
        cb?.({ ok: true, msg: chatMsg });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    // ---------- Live Voice Chat (WebRTC Peer-to-Peer Signaling) ----------
    socket.on("voice:peers_get", async ({ channelType, channelId } = {}, cb) => {
      const channel = normalizeVoiceChannel(channelType, channelId);
      if (!channel) return cb?.({ ok: false, error: "Invalid voice channel." });
      cb?.({ ok: true, channelKey: channel.channelKey, peers: getVoicePeerList(channel.channelKey) });
    });

    socket.on("voice:join", async ({ channelType, channelId, muted = false } = {}, cb) => {
      try {
        const channel = normalizeVoiceChannel(channelType, channelId);
        if (!channel) return cb?.({ ok: false, error: "Invalid voice channel." });

        const allowed = await verifyVoiceChannelMember(channel, user.userId);
        if (!allowed) return cb?.({ ok: false, error: "Not a participant in this room/match." });

        if (socket.voiceChannelKey && socket.voiceChannelKey !== channel.channelKey) {
          leaveVoiceChannel(socket, socket.voiceChannelKey);
        }

        if (!voiceChannels.has(channel.channelKey)) {
          voiceChannels.set(channel.channelKey, new Map());
        }
        const map = voiceChannels.get(channel.channelKey);
        map.set(String(user.userId), {
          userId: String(user.userId),
          username: user.username,
          avatar: user.avatar || "crown",
          muted: Boolean(muted),
          socketId: socket.id,
        });

        socket.join(`voice:${channel.channelKey}`);
        socket.voiceChannelKey = channel.channelKey;

        const peers = getVoicePeerList(channel.channelKey);
        io.to(`voice:${channel.channelKey}`).emit("voice:peers", {
          channelKey: channel.channelKey,
          peers,
        });
        io.to(channel.channelKey).emit("voice:peers", {
          channelKey: channel.channelKey,
          peers,
        });
        cb?.({ ok: true, channelKey: channel.channelKey, peers });
      } catch (err) {
        cb?.({ ok: false, error: err.message });
      }
    });

    socket.on("voice:leave", ({ channelType, channelId } = {}, cb) => {
      const channel = normalizeVoiceChannel(channelType, channelId);
      leaveVoiceChannel(socket, channel?.channelKey);
      cb?.({ ok: true });
    });

    socket.on("voice:mute_state", ({ channelType, channelId, muted = false } = {}, cb) => {
      const channel = normalizeVoiceChannel(channelType, channelId);
      if (!channel) return cb?.({ ok: false });
      const map = voiceChannels.get(channel.channelKey);
      if (map && map.has(String(user.userId))) {
        const entry = map.get(String(user.userId));
        entry.muted = Boolean(muted);
        const peers = getVoicePeerList(channel.channelKey);
        io.to(`voice:${channel.channelKey}`).emit("voice:peers", {
          channelKey: channel.channelKey,
          peers,
        });
        io.to(channel.channelKey).emit("voice:peers", {
          channelKey: channel.channelKey,
          peers,
        });
      }
      cb?.({ ok: true });
    });

    socket.on("voice:signal", ({ channelType, channelId, toUserId, kind, payload } = {}, cb) => {
      const rl = checkRateLimit(`vsig:${user.userId}`, 240, 30_000);
      if (!rl.ok) return cb?.({ ok: false, error: "Signal rate limit exceeded." });

      const channel = normalizeVoiceChannel(channelType, channelId);
      if (!channel || !toUserId || !["offer", "answer", "ice", "hangup"].includes(kind)) {
        return cb?.({ ok: false, error: "Invalid signal." });
      }
      if (socket.voiceChannelKey !== channel.channelKey) {
        return cb?.({ ok: false, error: "Join voice first." });
      }

      io.to(`user:${String(toUserId)}`).emit("voice:signal", {
        channelKey: channel.channelKey,
        fromUserId: String(user.userId),
        fromUsername: user.username,
        fromAvatar: user.avatar || "crown",
        kind,
        payload,
      });
      cb?.({ ok: true });
    });

    // ---------- Disconnect & Reconnection ----------
    socket.on("disconnect", async () => {
      leaveVoiceChannel(socket);
      matchmaking.removePlayer(user.userId);
      io.to("lobby:public").emit("matchmaking:queues", matchmaking.getQueueSnapshot());

      const set = userSockets.get(user.userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          userSockets.delete(user.userId);
          try {
            const db = await getDb();
            await db.collection("users").updateOne(
              { _id: new ObjectId(user.userId) },
              { $set: { isOnline: false, lastSeen: new Date() } }
            );
          } catch {
            // Ignore
          }
        }
      }

      if (socket.currentMatchId && activeMatches.has(socket.currentMatchId)) {
        const entry = activeMatches.get(socket.currentMatchId);
        const stillOnline = userSockets.has(user.userId);
        if (!stillOnline && entry.state.status === "active") {
          const p = entry.state.players.find((pl) => String(pl.userId) === String(user.userId));
          if (p) {
            p.isConnected = false;
            broadcastMatchState(entry);
          }
        }
      }
    });
  });

  return io;
}

module.exports = { attachSocketServer };
