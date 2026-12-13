"use server";

// Server Actions for Live Voice Chat (WebRTC Signaling) + Live Room/Match Text Chat
// Provides full serverless support (e.g. Vercel) alongside Socket.IO real-time transport.
import crypto from "crypto";
import { getDb } from "@/lib/mongodb";
import { requireSessionFast, requireUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/validation";

function normalizeChannel(channelType, channelId) {
  const type = channelType === "room" ? "room" : channelType === "match" ? "match" : null;
  const id = String(channelId || "").trim();
  if (!type || !id || id.length > 80) return null;
  const cleanId = type === "room" ? id.toUpperCase() : id;
  return {
    type,
    id: cleanId,
    channelKey: `${type}:${cleanId}`,
  };
}

async function verifyParticipant(db, user, channel) {
  if (channel.type === "room") {
    const room = await db.collection("rooms").findOne({ roomCode: channel.id });
    if (!room) return { ok: false, error: "Room not found." };
    const isMember = (room.players || []).some((p) => String(p.userId) === String(user.id));
    if (!isMember) return { ok: false, error: "You are not in this room." };
    return { ok: true, doc: room };
  }

  const match = await db.collection("matches").findOne({ matchId: channel.id });
  if (!match) return { ok: false, error: "Match not found." };
  const isMember =
    (match.players || []).some((p) => String(p.userId) === String(user.id)) ||
    String(match.ownerUserId || "") === String(user.id);
  if (!isMember) return { ok: false, error: "You are not a participant in this match." };
  return { ok: true, doc: match };
}

export async function sendChannelChatAction({ channelType, channelId, message }) {
  try {
    const user = await requireUser();
    const channel = normalizeChannel(channelType, channelId);
    if (!channel) return { ok: false, error: "Invalid chat channel." };

    const rl = checkRateLimit(`livechat:${user.id}`, 15, 20_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Chat cooldown active." };

    const clean = sanitizeText(message, 160);
    if (!clean) return { ok: false, error: "Empty message." };

    const db = await getDb();
    const authz = await verifyParticipant(db, user, channel);
    if (!authz.ok) return authz;

    const msg = {
      id: `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      userId: String(user.id),
      username: user.username,
      avatar: user.avatar || "crown",
      message: clean,
      timestamp: Date.now(),
    };

    const collection = channel.type === "room" ? "rooms" : "matches";
    const filter = channel.type === "room" ? { roomCode: channel.id } : { matchId: channel.id };

    await db.collection(collection).updateOne(filter, {
      $push: { chatMessages: { $each: [msg], $slice: -50 } },
    });

    return { ok: true, msg };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function fetchChannelChatAction({ channelType, channelId }) {
  try {
    const user = await requireSessionFast();
    const channel = normalizeChannel(channelType, channelId);
    if (!channel) return { ok: false, error: "Invalid chat channel." };

    const db = await getDb();
    const authz = await verifyParticipant(db, user, channel);
    if (!authz.ok) return authz;

    const messages = Array.isArray(authz.doc.chatMessages) ? authz.doc.chatMessages.slice(-50) : [];
    return { ok: true, messages };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function listActivePeers(db, channelKey) {
  const cutoff = new Date(Date.now() - 20_000);
  const docs = await db
    .collection("rtc_presence")
    .find({ channelKey, updatedAt: { $gte: cutoff } })
    .toArray();

  return docs.map((d) => ({
    userId: String(d.userId),
    username: d.username,
    avatar: d.avatar || "crown",
    muted: Boolean(d.muted),
  }));
}

export async function setVoicePresenceAction({ channelType, channelId, active, muted = false }) {
  try {
    const user = await requireUser();
    const channel = normalizeChannel(channelType, channelId);
    if (!channel) return { ok: false, error: "Invalid voice channel." };

    const db = await getDb();
    const authz = await verifyParticipant(db, user, channel);
    if (!authz.ok) return authz;

    if (active) {
      await db.collection("rtc_presence").updateOne(
        { channelKey: channel.channelKey, userId: String(user.id) },
        {
          $set: {
            channelKey: channel.channelKey,
            userId: String(user.id),
            username: user.username,
            avatar: user.avatar || "crown",
            muted: Boolean(muted),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    } else {
      await db.collection("rtc_presence").deleteOne({
        channelKey: channel.channelKey,
        userId: String(user.id),
      });
      await db.collection("rtc_signals").deleteMany({
        channelKey: channel.channelKey,
        $or: [{ fromUserId: String(user.id) }, { toUserId: String(user.id) }],
      });
    }

    const peers = await listActivePeers(db, channel.channelKey);
    return { ok: true, peers };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function sendRtcSignalAction({ channelType, channelId, toUserId, kind, payload }) {
  try {
    const user = await requireSessionFast();
    const channel = normalizeChannel(channelType, channelId);
    if (!channel) return { ok: false, error: "Invalid voice channel." };

    if (!["offer", "answer", "ice", "hangup"].includes(kind)) {
      return { ok: false, error: "Invalid signal type." };
    }
    const targetId = String(toUserId || "").trim();
    if (!targetId || targetId === String(user.id)) {
      return { ok: false, error: "Invalid target peer." };
    }

    const rl = checkRateLimit(`rtcsig:${user.id}`, 180, 30_000);
    if (!rl.ok) return { ok: false, error: "Signal rate limit exceeded." };

    const serialized = JSON.stringify(payload || {});
    if (serialized.length > 24_000) {
      return { ok: false, error: "Signal payload too large." };
    }

    const db = await getDb();
    const authz = await verifyParticipant(db, user, channel);
    if (!authz.ok) return authz;

    await db.collection("rtc_signals").insertOne({
      channelKey: channel.channelKey,
      fromUserId: String(user.id),
      fromUsername: user.username,
      fromAvatar: user.avatar || "crown",
      toUserId: targetId,
      kind,
      payload: payload || null,
      createdAt: new Date(),
    });

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function pollRtcSignalsAction({ channelType, channelId, active = false, muted = false }) {
  try {
    const user = await requireSessionFast();
    const channel = normalizeChannel(channelType, channelId);
    if (!channel) return { ok: false, error: "Invalid voice channel." };

    const db = await getDb();
    const authz = await verifyParticipant(db, user, channel);
    if (!authz.ok) return authz;

    if (active) {
      await db.collection("rtc_presence").updateOne(
        { channelKey: channel.channelKey, userId: String(user.id) },
        {
          $set: {
            channelKey: channel.channelKey,
            userId: String(user.id),
            username: user.username,
            avatar: user.avatar || "crown",
            muted: Boolean(muted),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    const peers = await listActivePeers(db, channel.channelKey);
    let signals = [];

    if (active) {
      const docs = await db
        .collection("rtc_signals")
        .find({ channelKey: channel.channelKey, toUserId: String(user.id) })
        .sort({ createdAt: 1 })
        .limit(40)
        .toArray();

      if (docs.length > 0) {
        const ids = docs.map((d) => d._id);
        await db.collection("rtc_signals").deleteMany({ _id: { $in: ids } });
        signals = docs.map((d) => ({
          id: String(d._id),
          channelKey: d.channelKey,
          fromUserId: d.fromUserId,
          fromUsername: d.fromUsername,
          fromAvatar: d.fromAvatar,
          kind: d.kind,
          payload: d.payload,
        }));
      }
    }

    const chatMessages = Array.isArray(authz.doc.chatMessages)
      ? authz.doc.chatMessages.slice(-50)
      : [];

    return { ok: true, peers, signals, chatMessages };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
