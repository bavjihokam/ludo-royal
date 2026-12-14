// Global World Chat, Friend 1-on-1 DM & 1v1 Head-to-Head Rival Stats (JavaScript Only)
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { sanitizeText } from "./validation.js";

export function makeDmPairKey(userA, userB) {
  return [String(userA), String(userB)].sort().join("__");
}

export async function getRecentGlobalMessages(limit = 35) {
  const db = await getDb();
  const docs = await db
    .collection("global_chat_messages")
    .find({})
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return docs.reverse().map((m) => ({
    id: m._id.toString(),
    userId: m.userId,
    username: m.username,
    avatar: m.avatar || "crown",
    stateCode: m.stateCode || "",
    text: m.text,
    roomCode: m.roomCode || null,
    createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : null,
  }));
}

export async function postGlobalMessage({ user, text }) {
  const clean = sanitizeText(text, 200);
  if (!clean) return { ok: false, error: "Message cannot be empty." };

  // Auto-detect a 6-char uppercase room code like ABC123 so players can 1-tap Join!
  const codeMatch = clean.match(/\b([A-Z0-9]{6})\b/);
  const roomCode = codeMatch ? codeMatch[1] : null;

  const db = await getDb();
  const doc = {
    userId: String(user.id),
    username: user.username,
    avatar: user.avatar || "crown",
    stateCode: user.stateCode || "",
    text: clean,
    roomCode,
    createdAt: new Date(),
  };
  const ins = await db.collection("global_chat_messages").insertOne(doc);
  return { ok: true, id: ins.insertedId.toString() };
}

export async function deleteGlobalMessage({ userId, messageId }) {
  if (!ObjectId.isValid(messageId)) return { ok: false, error: "Invalid message." };
  const db = await getDb();
  const res = await db.collection("global_chat_messages").deleteOne({
    _id: new ObjectId(messageId),
    userId: String(userId),
  });
  return { ok: res.deletedCount > 0 };
}

export async function getDirectMessages(userId, friendId, limit = 40) {
  const db = await getDb();
  const pairKey = makeDmPairKey(userId, friendId);
  const docs = await db
    .collection("direct_messages")
    .find({ pairKey })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();
  return docs.reverse().map((d) => ({
    id: d._id.toString(),
    fromUserId: d.fromUserId,
    fromUsername: d.fromUsername,
    text: d.text,
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  }));
}

export async function sendDirectMessage({ user, friendId, text }) {
  const clean = sanitizeText(text, 240);
  if (!clean) return { ok: false, error: "Message cannot be empty." };
  if (String(user.id) === String(friendId)) return { ok: false, error: "Cannot message yourself." };

  const db = await getDb();
  const pairKey = makeDmPairKey(user.id, friendId);
  const now = new Date();
  await db.collection("direct_messages").insertOne({
    pairKey,
    fromUserId: String(user.id),
    fromUsername: user.username,
    toUserId: String(friendId),
    text: clean,
    createdAt: now,
  });

  // Notify recipient cleanly
  await db
    .collection("notifications")
    .insertOne({
      userId: String(friendId),
      type: "direct_message",
      title: `💬 Message from ${user.username}`,
      message: clean.slice(0, 90),
      link: "/friends",
      read: false,
      createdAt: now,
    })
    .catch(() => {});

  return { ok: true };
}

export async function computeRivalHeadToHead(userId, friendUsernames = []) {
  if (!friendUsernames.length) return {};
  const db = await getDb();
  const history = await db
    .collection("game_history")
    .find({ userId: String(userId) })
    .project({ won: 1, placement: 1, opponents: 1 })
    .sort({ completedAt: -1 })
    .limit(200)
    .toArray();

  const stats = {};
  for (const name of friendUsernames) {
    stats[name] = { wins: 0, losses: 0, matches: 0 };
  }

  for (const h of history) {
    for (const opp of h.opponents || []) {
      if (stats[opp.username]) {
        stats[opp.username].matches += 1;
        if (h.placement < opp.rank) stats[opp.username].wins += 1;
        else if (opp.rank < h.placement) stats[opp.username].losses += 1;
      }
    }
  }
  return stats;
}
