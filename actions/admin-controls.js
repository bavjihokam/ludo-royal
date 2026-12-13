"use server";

// Complete RBAC-Protected & Audit-Logged Admin Server Actions (Modules 5–13)
import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import {
  hashAdminPassword,
  logAdminAudit,
  requireAdminPermission,
} from "@/lib/admin-auth";
import { VALID_ADMIN_ROLES } from "@/lib/admin-rbac";
import {
  applyTokenMove,
  createInitialGameState,
  getActivePlayer,
  rollDiceForState,
} from "@/lib/game-engine";
import { recordDiceAudit, recordGameEvent } from "@/lib/game-audit";
import { approveUtrOrder, refundVerifiedOrder, rejectUtrOrder } from "@/lib/payment-gateway";
import { sanitizeText, validateEmail, validatePassword, validateUsername } from "@/lib/validation";

function formatAuthError(err) {
  if (err.message === "ADMIN_AUTH_REQUIRED") return "Administrator sign-in required.";
  if (err.message?.startsWith("FORBIDDEN_PERMISSION:")) {
    return `Access Denied: Your role lacks permission (${err.message.split(":")[1]}).`;
  }
  return err.message || "Action failed.";
}

// ---------- MODULE 7: LIVE MATCH MODERATION CONTROLS ----------

export async function pauseMatchAdminAction(matchId, reason) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const cleanReason = sanitizeText(reason || "Technical / moderation review", 200);

    if (global._ludoRoyalControl?.pauseMatch) {
      const liveRes = await global._ludoRoyalControl.pauseMatch(matchId, cleanReason, admin);
      if (!liveRes.ok) return liveRes;
    } else {
      const db = await getDb();
      const res = await db.collection("matches").updateOne(
        { matchId, status: "active" },
        {
          $set: {
            status: "paused",
            pauseReason: cleanReason,
            "gameState.status": "paused",
            "gameState.pauseReason": cleanReason,
            updatedAt: new Date(),
          },
        }
      );
      if (res.matchedCount === 0) return { ok: false, error: "Active match not found." };
    }

    await logAdminAudit({
      admin,
      action: "MATCH_PAUSE",
      targetType: "match",
      targetId: matchId,
      reason: cleanReason,
    });
    revalidatePath(`/admin/matches/${matchId}`);
    revalidatePath("/admin/matches/live");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function resumeMatchAdminAction(matchId) {
  try {
    const admin = await requireAdminPermission("matches:moderate");

    if (global._ludoRoyalControl?.resumeMatch) {
      const liveRes = await global._ludoRoyalControl.resumeMatch(matchId, admin);
      if (!liveRes.ok) return liveRes;
    } else {
      const db = await getDb();
      const res = await db.collection("matches").updateOne(
        { matchId, status: "paused" },
        {
          $set: {
            status: "active",
            pauseReason: null,
            "gameState.status": "active",
            "gameState.pauseReason": null,
            updatedAt: new Date(),
          },
        }
      );
      if (res.matchedCount === 0) return { ok: false, error: "Paused match not found." };
    }

    await logAdminAudit({
      admin,
      action: "MATCH_RESUME",
      targetType: "match",
      targetId: matchId,
      reason: "Match resumed",
    });
    revalidatePath(`/admin/matches/${matchId}`);
    revalidatePath("/admin/matches/live");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function cancelMatchAdminAction(matchId, reason) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const cleanReason = sanitizeText(reason || "", 200);
    if (cleanReason.length < 4) {
      return { ok: false, error: "Please enter a clear cancellation reason (min 4 characters)." };
    }

    if (global._ludoRoyalControl?.cancelMatch) {
      const liveRes = await global._ludoRoyalControl.cancelMatch(matchId, cleanReason, admin);
      if (!liveRes.ok) return liveRes;
    } else {
      const db = await getDb();
      await db.collection("matches").updateOne(
        { matchId },
        {
          $set: {
            status: "cancelled",
            cancelReason: cleanReason,
            "gameState.status": "cancelled",
            "gameState.phase": "FINISHED",
            "gameState.cancelReason": cleanReason,
            updatedAt: new Date(),
          },
        }
      );
    }

    await logAdminAudit({
      admin,
      action: "MATCH_CANCEL",
      targetType: "match",
      targetId: matchId,
      reason: cleanReason,
    });
    revalidatePath(`/admin/matches/${matchId}`);
    revalidatePath("/admin/matches/live");
    revalidatePath("/admin/matches");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function disconnectPlayerAdminAction(matchId, targetUserId, reason) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const cleanReason = sanitizeText(reason || "Disruptive behavior", 200);

    if (global._ludoRoyalControl?.disconnectPlayer) {
      const res = await global._ludoRoyalControl.disconnectPlayer(
        matchId,
        targetUserId,
        cleanReason,
        admin
      );
      if (!res.ok) return res;
    }

    await logAdminAudit({
      admin,
      action: "PLAYER_DISCONNECT",
      targetType: "match_player",
      targetId: `${matchId}:${targetUserId}`,
      reason: cleanReason,
    });
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function flagSuspiciousMatchAction(matchId, targetUsername, reason) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const cleanReason = sanitizeText(reason || "Flagged during live moderation", 250);
    const db = await getDb();
    const now = new Date();

    await db.collection("matches").updateOne(
      { matchId },
      { $set: { flagged: true, flagReason: cleanReason, updatedAt: now } }
    );
    await db.collection("reported_players").insertOne({
      reporterId: admin.id,
      reporterUsername: `Admin: ${admin.username}`,
      reportedUsername: sanitizeText(targetUsername || "Match Flag", 40),
      matchId,
      reason: cleanReason,
      source: "admin",
      status: "open",
      resolutionNote: "",
      createdAt: now,
      updatedAt: now,
    });

    await logAdminAudit({
      admin,
      action: "MATCH_FLAG_SUSPICIOUS",
      targetType: "match",
      targetId: matchId,
      reason: cleanReason,
      metadata: { targetUsername },
    });
    revalidatePath(`/admin/matches/${matchId}`);
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

// ---------- MODULE 8: CUSTOM TEST ROOMS & TEST DICE CONTROLS ----------

export async function createTestRoomAdminAction({ name = "", playerCount = 4 } = {}) {
  try {
    const admin = await requireAdminPermission("test_rooms:manage");
    const count = [2, 3, 4].includes(Number(playerCount)) ? Number(playerCount) : 4;
    const roomCode = `TST${crypto.randomBytes(2).toString("hex").toUpperCase()}`.slice(0, 6);
    const matchId = `tst_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;

    const seats = Array.from({ length: count }).map((_, idx) => ({
      userId: `test_seat_${idx + 1}_${matchId}`,
      playerId: `TEST-P${idx + 1}`,
      username: `Test Player ${idx + 1}`,
      avatar: ["crown", "lion", "tiger", "eagle"][idx],
      isBot: false,
      isConnected: true,
    }));

    const gameState = createInitialGameState(seats, {
      matchId,
      mode: "test",
      isTestRoom: true,
      turnTimeoutMs: 0,
    });

    const db = await getDb();
    const now = new Date();
    const cleanName = sanitizeText(name || `QA Test Room ${roomCode}`, 45);

    await db.collection("rooms").insertOne({
      roomCode,
      name: cleanName,
      mode: "test",
      isTestRoom: true,
      testModeVisible: true,
      maxPlayers: count,
      status: "playing",
      hostId: admin.id,
      matchId,
      players: gameState.players,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection("matches").insertOne({
      matchId,
      roomCode,
      mode: "test",
      isTestRoom: true,
      testMode: true,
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

    await recordGameEvent({
      matchId,
      seq: 0,
      type: "TEST_ROOM_CREATED",
      actorId: admin.id,
      actorName: admin.username,
      payload: { roomCode, playerCount: count, testMode: true },
      snapshot: gameState,
    });

    await logAdminAudit({
      admin,
      action: "TEST_ROOM_CREATE",
      targetType: "test_room",
      targetId: matchId,
      reason: `Created TEST MODE room ${roomCode}`,
      metadata: { roomCode, count },
    });

    revalidatePath("/admin/test-rooms");
    revalidatePath("/admin/dice-testing");
    return { ok: true, matchId, roomCode };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function setTestRoomDiceAdminAction({ matchId, targetUserId = null, diceValue, confirmed = false }) {
  try {
    const admin = await requireAdminPermission("dice_testing:manage");
    if (!confirmed) {
      return { ok: false, error: "Explicit confirmation is required before applying a test dice result." };
    }

    const val = Number(diceValue);
    if (!Number.isInteger(val) || val < 1 || val > 6) {
      return { ok: false, error: "Dice value must be between 1 and 6." };
    }

    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!matchDoc) return { ok: false, error: "Match not found." };

    // ABSOLUTE FAIRNESS GUARANTEE: Reject ANY non-test / public match!
    if (matchDoc.isTestRoom !== true || matchDoc.gameState?.isTestRoom !== true) {
      await logAdminAudit({
        admin,
        action: "BLOCKED_PUBLIC_DICE_ATTEMPT",
        targetType: "match",
        targetId: matchId,
        reason: "Blocked attempt to set test dice on a public match",
      });
      return {
        ok: false,
        error: "BLOCKED: Public matches use cryptographically secure RNG only and can NEVER be overridden.",
      };
    }

    let updatedState = null;
    if (global._ludoRoyalControl?.setTestRoomDice) {
      const res = await global._ludoRoyalControl.setTestRoomDice(matchId, {
        targetUserId,
        diceValue: val,
        admin,
      });
      if (!res.ok) return res;
      updatedState = res.state || null;
    } else {
      const queued = {
        targetUserId: targetUserId ? String(targetUserId) : null,
        value: val,
        adminId: admin.id,
        adminUsername: admin.username,
        setAt: Date.now(),
      };
      const nextState = {
        ...matchDoc.gameState,
        queuedTestDice: queued,
        moveSeq: (matchDoc.gameState.moveSeq || 0) + 1,
        lastEvent: {
          ...(matchDoc.gameState.lastEvent || {}),
          message: `[TEST MODE] Next dice queued as ${val} by ${admin.username}.`,
          timestamp: Date.now(),
        },
      };
      await db.collection("matches").updateOne(
        { matchId, isTestRoom: true },
        { $set: { gameState: nextState, updatedAt: new Date() } }
      );
      updatedState = nextState;
    }

    await logAdminAudit({
      admin,
      action: "TEST_DICE_SET",
      targetType: "test_match",
      targetId: matchId,
      reason: `Queued test dice=${val}`,
      metadata: { targetUserId, diceValue: val },
    });

    revalidatePath("/admin/dice-testing");
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true, state: updatedState };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function enableAdminBoardControlAction(matchId, reason = "") {
  try {
    const admin = await requireAdminPermission("settings:manage");
    const cleanReason = sanitizeText(reason || "Super Admin live board control", 200);
    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!matchDoc || !matchDoc.gameState) return { ok: false, error: "Match not found." };

    let updatedState = null;
    if (global._ludoRoyalControl?.enableAdminBoardControl) {
      const res = await global._ludoRoyalControl.enableAdminBoardControl(matchId, cleanReason, admin);
      if (!res.ok) return res;
      updatedState = res.state || null;
    } else {
      const nextState = {
        ...matchDoc.gameState,
        isTestRoom: true,
        testMode: true,
        turnDeadline: null,
        moveSeq: (matchDoc.gameState.moveSeq || 0) + 1,
        lastEvent: {
          type: "ADMIN_BOARD_CONTROL_ENABLED",
          actorId: admin.id,
          actorName: admin.username,
          message: `[TEST MODE] Admin Board Control enabled by ${admin.username} (non-competitive).`,
          timestamp: Date.now(),
        },
      };
      await db.collection("matches").updateOne(
        { matchId: String(matchId) },
        { $set: { isTestRoom: true, gameState: nextState, updatedAt: new Date() } }
      );
      await recordGameEvent({
        matchId: String(matchId),
        seq: nextState.moveSeq,
        type: "ADMIN_BOARD_CONTROL_ENABLED",
        actorId: admin.id,
        actorName: admin.username,
        payload: { reason: cleanReason },
        snapshot: nextState,
      });
      updatedState = nextState;
    }

    await logAdminAudit({
      admin,
      action: "ADMIN_BOARD_CONTROL_ENABLED",
      targetType: "match",
      targetId: String(matchId),
      reason: cleanReason,
    });
    revalidatePath(`/admin/matches/${matchId}`);
    revalidatePath("/admin/matches/live");
    return { ok: true, state: updatedState };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function setAdminTokenPositionAction({ matchId, targetUserId, tokenIndex, newPos }) {
  try {
    const admin = await requireAdminPermission("dice_testing:manage");
    const tIdx = Number(tokenIndex);
    const pos = Number(newPos);
    if (!Number.isInteger(tIdx) || tIdx < 0 || tIdx > 3) {
      return { ok: false, error: "Token index must be 0..3." };
    }
    if (!Number.isInteger(pos) || pos < -1 || pos > 56) {
      return { ok: false, error: "Position must be between -1 (Yard) and 56 (Home)." };
    }

    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!matchDoc || !matchDoc.gameState) return { ok: false, error: "Match not found." };
    if (matchDoc.isTestRoom !== true || matchDoc.gameState.isTestRoom !== true) {
      return {
        ok: false,
        error: "Enable visible Test / Board Control Mode before editing token positions.",
      };
    }

    let updatedState = null;
    if (global._ludoRoyalControl?.setTokenPosition) {
      const res = await global._ludoRoyalControl.setTokenPosition(matchId, {
        targetUserId,
        tokenIndex: tIdx,
        newPos: pos,
        admin,
      });
      if (!res.ok) return res;
      updatedState = res.state || null;
    } else {
      const nextState = JSON.parse(JSON.stringify(matchDoc.gameState));
      const player = nextState.players.find((p) => String(p.userId) === String(targetUserId));
      if (!player) return { ok: false, error: "Player not found." };
      const prevPos = player.tokens[tIdx];
      player.tokens[tIdx] = pos;
      player.finishedCount = player.tokens.filter((x) => x === 56).length;
      nextState.moveSeq = (nextState.moveSeq || 0) + 1;
      nextState.lastEvent = {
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
      await db.collection("matches").updateOne(
        { matchId: String(matchId) },
        { $set: { gameState: nextState, updatedAt: new Date() } }
      );
      await recordGameEvent({
        matchId: String(matchId),
        seq: nextState.moveSeq,
        type: "ADMIN_SET_TOKEN_POS",
        actorId: admin.id,
        actorName: admin.username,
        color: player.color,
        payload: { targetUserId, tokenIndex: tIdx, fromPos: prevPos, toPos: pos },
        snapshot: nextState,
      });
      updatedState = nextState;
    }

    await logAdminAudit({
      admin,
      action: "ADMIN_SET_TOKEN_POS",
      targetType: "match",
      targetId: String(matchId),
      reason: `Moved token #${tIdx + 1} to pos ${pos}`,
      metadata: { targetUserId, tokenIndex: tIdx, newPos: pos },
    });
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true, state: updatedState };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function setAdminActiveTurnAction({ matchId, targetUserId }) {
  try {
    const admin = await requireAdminPermission("dice_testing:manage");
    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!matchDoc || !matchDoc.gameState) return { ok: false, error: "Match not found." };
    if (matchDoc.isTestRoom !== true || matchDoc.gameState.isTestRoom !== true) {
      return {
        ok: false,
        error: "Enable visible Test / Board Control Mode before switching turns.",
      };
    }

    let updatedState = null;
    if (global._ludoRoyalControl?.setActiveTurn) {
      const res = await global._ludoRoyalControl.setActiveTurn(matchId, { targetUserId, admin });
      if (!res.ok) return res;
      updatedState = res.state || null;
    } else {
      const nextState = JSON.parse(JSON.stringify(matchDoc.gameState));
      const pIdx = nextState.players.findIndex((p) => String(p.userId) === String(targetUserId));
      if (pIdx === -1) return { ok: false, error: "Player not found." };
      nextState.turnIndex = pIdx;
      nextState.phase = "ROLL";
      nextState.validMoves = [];
      nextState.consecutiveSixes = 0;
      nextState.moveSeq = (nextState.moveSeq || 0) + 1;
      nextState.lastEvent = {
        type: "ADMIN_SET_TURN",
        actorId: admin.id,
        actorName: admin.username,
        color: nextState.players[pIdx].color,
        message: `[ADMIN CONTROL] Active turn switched to ${nextState.players[pIdx].username}.`,
        timestamp: Date.now(),
      };
      await db.collection("matches").updateOne(
        { matchId: String(matchId) },
        { $set: { gameState: nextState, updatedAt: new Date() } }
      );
      await recordGameEvent({
        matchId: String(matchId),
        seq: nextState.moveSeq,
        type: "ADMIN_SET_TURN",
        actorId: admin.id,
        actorName: admin.username,
        color: nextState.players[pIdx].color,
        payload: { targetUserId },
        snapshot: nextState,
      });
      updatedState = nextState;
    }

    await logAdminAudit({
      admin,
      action: "ADMIN_SET_TURN",
      targetType: "match",
      targetId: String(matchId),
      reason: `Switched active turn to ${targetUserId}`,
      metadata: { targetUserId },
    });
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true, state: updatedState };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

// Allows Test Admin to execute a roll or move inside a designated TEST MODE room to test scenarios live
export async function executeTestMatchAction({ matchId, actionType, tokenIndex = 0 }) {
  try {
    const admin = await requireAdminPermission("dice_testing:manage");
    const db = await getDb();
    const doc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!doc || !doc.gameState) return { ok: false, error: "Match not found." };
    if (doc.isTestRoom !== true) {
      return { ok: false, error: "BLOCKED: Only designated TEST MODE rooms can be stepped by Test Admin." };
    }

    const active = getActivePlayer(doc.gameState);
    if (!active) return { ok: false, error: "No active player." };

    let nextState = doc.gameState;
    if (actionType === "roll") {
      const rolled = rollDiceForState(doc.gameState, active.userId, { bypassActorCheck: true });
      if (!rolled.ok) return rolled;
      nextState = rolled.state;
      await Promise.all([
        recordDiceAudit({
          matchId,
          seq: nextState.moveSeq,
          userId: active.userId,
          playerId: active.playerId,
          username: active.username,
          color: active.color,
          diceValue: rolled.diceValue,
          rngSource: rolled.rngSource,
          isTestRoom: true,
          setByAdminId: rolled.setByAdminId,
          setByAdminUsername: rolled.setByAdminUsername,
        }),
        recordGameEvent({
          matchId,
          seq: nextState.moveSeq,
          type: nextState.lastEvent?.type || "DICE_ROLLED",
          actorId: active.userId,
          actorName: active.username,
          color: active.color,
          payload: { diceValue: rolled.diceValue, rngSource: rolled.rngSource, message: nextState.lastEvent?.message },
          snapshot: nextState,
        }),
      ]);
    } else if (actionType === "move") {
      const moved = applyTokenMove(doc.gameState, active.userId, tokenIndex, { bypassActorCheck: true });
      if (!moved.ok) return moved;
      nextState = moved.state;
      await recordGameEvent({
        matchId,
        seq: nextState.moveSeq,
        type: nextState.lastEvent?.type || "TOKEN_MOVED",
        actorId: active.userId,
        actorName: active.username,
        color: active.color,
        payload: { tokenIndex, captured: moved.captured, message: nextState.lastEvent?.message },
        snapshot: nextState,
      });
    }

    await db.collection("matches").updateOne(
      { matchId },
      { $set: { status: nextState.status, gameState: nextState, turnCount: nextState.turnNumber, updatedAt: new Date() } }
    );

    if (global._ludoRoyalIO) {
      global._ludoRoyalIO.to(`match:${matchId}`).emit("match:state", { matchId, state: nextState, serverTime: Date.now() });
      global._ludoRoyalIO.to(`spectator:${matchId}`).emit("spectator:state", { matchId, state: nextState, serverTime: Date.now() });
    }

    revalidatePath("/admin/dice-testing");
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true, state: nextState };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function resetTestMatchAdminAction(matchId) {
  try {
    const admin = await requireAdminPermission("dice_testing:manage");
    const db = await getDb();
    const doc = await db.collection("matches").findOne({ matchId: String(matchId) });
    if (!doc) return { ok: false, error: "Match not found." };
    if (doc.isTestRoom !== true) {
      return { ok: false, error: "BLOCKED: Public matches cannot be reset." };
    }

    if (global._ludoRoyalControl?.resetTestMatch) {
      const res = await global._ludoRoyalControl.resetTestMatch(matchId, admin);
      if (!res.ok) return res;
    } else {
      const fresh = createInitialGameState(doc.gameState.players, {
        matchId,
        mode: "test",
        isTestRoom: true,
        turnTimeoutMs: 0,
      });
      await db.collection("matches").updateOne(
        { matchId },
        { $set: { status: "active", gameState: fresh, turnCount: 0, updatedAt: new Date() } }
      );
    }

    await logAdminAudit({
      admin,
      action: "TEST_MATCH_RESET",
      targetType: "test_match",
      targetId: matchId,
      reason: "Test match reset to initial state",
    });

    revalidatePath("/admin/dice-testing");
    revalidatePath("/admin/test-rooms");
    revalidatePath(`/admin/matches/${matchId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

// ---------- MODULE 10: USER MANAGEMENT ----------

export async function suspendUserAdminAction(targetUserId, reason) {
  try {
    const admin = await requireAdminPermission("users:manage");
    if (!ObjectId.isValid(targetUserId)) return { ok: false, error: "Invalid user ID." };
    const cleanReason = sanitizeText(reason || "Policy violation", 200);

    const db = await getDb();
    await db.collection("users").updateOne(
      { _id: new ObjectId(targetUserId) },
      { $set: { isBanned: true, isOnline: false, suspendedReason: cleanReason, updatedAt: new Date() } }
    );

    await logAdminAudit({
      admin,
      action: "USER_SUSPEND",
      targetType: "user",
      targetId: targetUserId,
      reason: cleanReason,
    });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function restoreUserAdminAction(targetUserId) {
  try {
    const admin = await requireAdminPermission("users:manage");
    if (!ObjectId.isValid(targetUserId)) return { ok: false, error: "Invalid user ID." };

    const db = await getDb();
    await db.collection("users").updateOne(
      { _id: new ObjectId(targetUserId) },
      { $set: { isBanned: false, suspendedReason: "", updatedAt: new Date() } }
    );

    await logAdminAudit({
      admin,
      action: "USER_RESTORE",
      targetType: "user",
      targetId: targetUserId,
      reason: "Account restored",
    });
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

// ---------- MODULE 3 & 4: PAYMENTS & STORE ADMIN ----------

export async function approveUtrOrderAdminAction(orderId) {
  try {
    const admin = await requireAdminPermission("payments:refund");
    const res = await approveUtrOrder({ orderId, admin });
    if (!res.ok) return res;

    await logAdminAudit({
      admin,
      action: "PAYMENT_UTR_APPROVE",
      targetType: "payment_order",
      targetId: orderId,
      reason: "Admin verified UPI UTR payment",
    });
    revalidatePath("/admin/payments");
    revalidatePath("/payments");
    revalidatePath("/store");
    return res;
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function rejectUtrOrderAdminAction(orderId, reason) {
  try {
    const admin = await requireAdminPermission("payments:refund");
    const cleanReason = sanitizeText(reason || "UTR not matched in bank statement", 200);
    const res = await rejectUtrOrder({ orderId, reason: cleanReason, admin });
    if (!res.ok) return res;

    await logAdminAudit({
      admin,
      action: "PAYMENT_UTR_REJECT",
      targetType: "payment_order",
      targetId: orderId,
      reason: cleanReason,
    });
    revalidatePath("/admin/payments");
    revalidatePath("/payments");
    return res;
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function refundOrderAdminAction(orderId, reason) {
  try {
    const admin = await requireAdminPermission("payments:refund");
    const cleanReason = sanitizeText(reason || "Customer refund request", 200);
    const res = await refundVerifiedOrder({ orderId, reason: cleanReason, admin });
    if (!res.ok) return res;

    await logAdminAudit({
      admin,
      action: "PAYMENT_REFUND",
      targetType: "payment_order",
      targetId: orderId,
      reason: cleanReason,
      metadata: { refundId: res.refundId },
    });
    revalidatePath("/admin/payments");
    return res;
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function updateRewardAdminAction({ rewardKey, coins, active, title }) {
  try {
    const admin = await requireAdminPermission("rewards:manage");
    const coinVal = Math.max(0, Math.min(100000, Math.floor(Number(coins) || 0)));
    const db = await getDb();

    await db.collection("rewards").updateOne(
      { rewardKey: String(rewardKey) },
      {
        $set: {
          coins: coinVal,
          active: Boolean(active),
          ...(title ? { title: sanitizeText(title, 60) } : {}),
          updatedAt: new Date(),
        },
      }
    );

    await logAdminAudit({
      admin,
      action: "REWARD_UPDATE",
      targetType: "reward",
      targetId: rewardKey,
      reason: `Updated coins=${coinVal}, active=${Boolean(active)}`,
    });
    revalidatePath("/admin/rewards");
    revalidatePath("/rewards");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function createStoreProductAdminAction(formData) {
  try {
    const admin = await requireAdminPermission("store:manage");
    const name = sanitizeText(formData.get("name") || "", 60);
    const category = String(formData.get("category") || "token_skin");
    const priceInr = Math.max(1, Math.min(99999, Math.floor(Number(formData.get("priceInr")) || 49)));
    const description = sanitizeText(formData.get("description") || "", 220);
    const badge = sanitizeText(formData.get("badge") || "✨", 6) || "✨";

    if (name.length < 3) return { ok: false, error: "Product name must be at least 3 characters." };

    const productId = `${category}_${Date.now().toString(36)}`;
    const db = await getDb();
    const now = new Date();
    await db.collection("store_products").insertOne({
      productId,
      name,
      category,
      description,
      priceInr,
      durationDays: category === "subscription" ? 30 : null,
      previewData: { badge, style: productId },
      active: true,
      featured: false,
      createdAt: now,
      updatedAt: now,
    });

    await logAdminAudit({
      admin,
      action: "STORE_PRODUCT_CREATE",
      targetType: "store_product",
      targetId: productId,
      reason: `Created ${name} (₹${priceInr})`,
    });
    revalidatePath("/admin/store");
    revalidatePath("/store");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function toggleStoreProductAdminAction(productId, active) {
  try {
    const admin = await requireAdminPermission("store:manage");
    const db = await getDb();
    await db.collection("store_products").updateOne(
      { productId: String(productId) },
      { $set: { active: Boolean(active), updatedAt: new Date() } }
    );
    await logAdminAudit({
      admin,
      action: "STORE_PRODUCT_TOGGLE",
      targetType: "store_product",
      targetId: productId,
      reason: active ? "Enabled product" : "Disabled product",
    });
    revalidatePath("/admin/store");
    revalidatePath("/store");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

// ---------- REPORTS, ROLES & SETTINGS ----------

export async function updateReportStatusAdminAction(reportId, status, note) {
  try {
    const admin = await requireAdminPermission("reports:manage");
    if (!ObjectId.isValid(reportId)) return { ok: false, error: "Invalid report ID." };
    const cleanStatus = ["open", "reviewing", "resolved", "dismissed"].includes(status)
      ? status
      : "resolved";

    const db = await getDb();
    await db.collection("reported_players").updateOne(
      { _id: new ObjectId(reportId) },
      {
        $set: {
          status: cleanStatus,
          resolutionNote: sanitizeText(note || "", 200),
          handledBy: admin.username,
          updatedAt: new Date(),
        },
      }
    );

    await logAdminAudit({
      admin,
      action: "REPORT_UPDATE",
      targetType: "report",
      targetId: reportId,
      reason: `${cleanStatus}: ${note || ""}`,
    });
    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function createAdminUserAction(formData) {
  try {
    const admin = await requireAdminPermission("roles:manage");
    const uCheck = validateUsername(formData.get("username"));
    if (!uCheck.ok) return uCheck;
    const eCheck = validateEmail(formData.get("email"));
    if (!eCheck.ok) return eCheck;
    const pCheck = validatePassword(formData.get("password"));
    if (!pCheck.ok) return pCheck;
    const roleKey = String(formData.get("roleKey") || "SUPPORT_ADMIN");
    if (!VALID_ADMIN_ROLES.includes(roleKey)) return { ok: false, error: "Invalid admin role." };

    const db = await getDb();
    const exists = await db.collection("admin_users").findOne({
      $or: [{ usernameLower: uCheck.value.toLowerCase() }, { emailLower: eCheck.value }],
    });
    if (exists) return { ok: false, error: "An admin with that username or email already exists." };

    const passwordHash = await hashAdminPassword(pCheck.value);
    const now = new Date();
    const ins = await db.collection("admin_users").insertOne({
      username: uCheck.value,
      usernameLower: uCheck.value.toLowerCase(),
      email: eCheck.value,
      emailLower: eCheck.value,
      passwordHash,
      roleKey,
      active: true,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await logAdminAudit({
      admin,
      action: "ADMIN_USER_CREATE",
      targetType: "admin_user",
      targetId: String(ins.insertedId),
      reason: `Created ${roleKey}: ${uCheck.value}`,
    });
    revalidatePath("/admin/roles");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function updateAdminUserRoleAction(targetAdminId, roleKey) {
  try {
    const admin = await requireAdminPermission("roles:manage");
    if (!ObjectId.isValid(targetAdminId)) return { ok: false, error: "Invalid admin ID." };
    if (targetAdminId === admin.id) return { ok: false, error: "Cannot change your own role." };
    if (!VALID_ADMIN_ROLES.includes(roleKey)) return { ok: false, error: "Invalid role." };

    const db = await getDb();
    await db.collection("admin_users").updateOne(
      { _id: new ObjectId(targetAdminId) },
      { $set: { roleKey, updatedAt: new Date() } }
    );

    await logAdminAudit({
      admin,
      action: "ADMIN_ROLE_UPDATE",
      targetType: "admin_user",
      targetId: targetAdminId,
      reason: `Changed role to ${roleKey}`,
    });
    revalidatePath("/admin/roles");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function updatePlatformSettingsAction(formData) {
  try {
    const admin = await requireAdminPermission("settings:manage");
    const db = await getDb();

    const maintenanceMode = formData.get("maintenanceMode") === "on";
    const maintenanceMessage = sanitizeText(formData.get("maintenanceMessage") || "", 200);
    const announcementBanner = sanitizeText(formData.get("announcementBanner") || "", 200);
    const paymentProvider = ["upi_direct", "upi_sandbox", "razorpay", "cashfree"].includes(
      String(formData.get("paymentProvider"))
    )
      ? String(formData.get("paymentProvider"))
      : "upi_direct";
    const upiVpa = sanitizeText(formData.get("upiVpa") || "ludoroyal@upi", 80);
    const upiMerchantName = sanitizeText(formData.get("upiMerchantName") || "Ludo Royal Store", 60);

    await db.collection("platform_settings").updateOne(
      { key: "global" },
      {
        $set: {
          maintenanceMode,
          maintenanceMessage,
          announcementBanner,
          paymentProvider,
          upiVpa,
          upiMerchantName,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    await logAdminAudit({
      admin,
      action: "SETTINGS_UPDATE",
      targetType: "platform_settings",
      targetId: "global",
      reason: `Provider=${paymentProvider}, Maintenance=${maintenanceMode}`,
    });
    revalidatePath("/admin/settings");
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function broadcastAnnouncementAction(formData) {
  try {
    const admin = await requireAdminPermission("notifications:send");
    const title = sanitizeText(formData.get("title") || "", 80);
    const body = sanitizeText(formData.get("body") || "", 240);
    const type = formData.get("type") === "maintenance" ? "maintenance" : "admin_announcement";

    if (title.length < 3 || body.length < 5) {
      return { ok: false, error: "Title and message are required." };
    }

    const db = await getDb();
    const users = await db.collection("users").find({ isBanned: { $ne: true } }).project({ _id: 1 }).limit(500).toArray();
    const now = new Date();

    if (users.length > 0) {
      await db.collection("notifications").insertMany(
        users.map((u) => ({
          userId: String(u._id),
          type,
          title,
          body,
          data: { fromAdmin: admin.username },
          read: false,
          createdAt: now,
        }))
      );
    }

    if (global._ludoRoyalIO) {
      global._ludoRoyalIO.emit("notification:new", {
        type,
        title,
        body,
        createdAt: now.toISOString(),
      });
    }

    await logAdminAudit({
      admin,
      action: "BROADCAST_NOTIFICATION",
      targetType: "notifications",
      targetId: `${users.length}_users`,
      reason: title,
    });
    revalidatePath("/admin/settings");
    return { ok: true, count: users.length };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}
