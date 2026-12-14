// Royal Clubs / Clans Service (JavaScript Only)
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { sanitizeText } from "./validation.js";

export const CLUB_EMBLEMS = ["👑", "🦁", "🐉", "⚔️", "🔥", "🦅", "💎", "🛡️"];

export async function getUserClub(userId) {
  const db = await getDb();
  const club = await db.collection("clubs").findOne({ "members.userId": String(userId) });
  if (!club) return null;
  const messages = await db
    .collection("club_messages")
    .find({ clubId: club.clubId })
    .sort({ createdAt: -1 })
    .limit(40)
    .toArray();

  return {
    clubId: club.clubId,
    name: club.name,
    tag: club.tag,
    emblem: club.emblem || "👑",
    description: club.description || "",
    leaderId: club.leaderId,
    leaderUsername: club.leaderUsername,
    maxMembers: club.maxMembers || 20,
    memberCount: (club.members || []).length,
    totalTrophies: Number(club.totalTrophies || 0),
    members: (club.members || []).map((m) => ({
      userId: m.userId,
      username: m.username,
      avatar: m.avatar || "crown",
      role: m.role || "member",
      trophies: Number(m.trophies || 0),
      joinedAt: m.joinedAt ? new Date(m.joinedAt).toISOString() : null,
    })),
    messages: messages.reverse().map((msg) => ({
      id: msg._id.toString(),
      userId: msg.userId,
      username: msg.username,
      avatar: msg.avatar || "crown",
      text: msg.text,
      createdAt: msg.createdAt ? new Date(msg.createdAt).toISOString() : null,
    })),
  };
}

export async function listTopClubs(limit = 25) {
  const db = await getDb();
  const docs = await db
    .collection("clubs")
    .find({})
    .sort({ totalTrophies: -1, memberCount: -1, createdAt: -1 })
    .limit(limit)
    .toArray();
  return docs.map((c, idx) => ({
    rank: idx + 1,
    clubId: c.clubId,
    name: c.name,
    tag: c.tag,
    emblem: c.emblem || "👑",
    description: c.description || "",
    leaderUsername: c.leaderUsername,
    memberCount: (c.members || []).length,
    maxMembers: c.maxMembers || 20,
    totalTrophies: Number(c.totalTrophies || 0),
  }));
}

export async function createClub({ user, name, tag, emblem, description }) {
  const cleanName = sanitizeText(name, 26);
  const cleanTag = String(tag || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 5);
  const cleanDesc = sanitizeText(description || "Royal Ludo warriors united!", 120);
  const cleanEmblem = CLUB_EMBLEMS.includes(emblem) ? emblem : "👑";

  if (cleanName.length < 3) return { ok: false, error: "Club name must be at least 3 characters." };
  if (cleanTag.length < 2) return { ok: false, error: "Club tag must be 2–5 letters/numbers." };

  const db = await getDb();
  const already = await db.collection("clubs").findOne({ "members.userId": String(user.id) });
  if (already) return { ok: false, error: "Leave your current club before creating a new one." };

  const dupTag = await db.collection("clubs").findOne({ tag: cleanTag });
  if (dupTag) return { ok: false, error: `Tag [${cleanTag}] is already taken.` };

  const now = new Date();
  const clubId = `club_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`;
  const doc = {
    clubId,
    name: cleanName,
    tag: cleanTag,
    emblem: cleanEmblem,
    description: cleanDesc,
    leaderId: String(user.id),
    leaderUsername: user.username,
    maxMembers: 20,
    memberCount: 1,
    totalTrophies: Number(user.stats?.wins || 0) * 10,
    members: [
      {
        userId: String(user.id),
        username: user.username,
        avatar: user.avatar || "crown",
        role: "leader",
        trophies: Number(user.stats?.wins || 0) * 10,
        joinedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  await db.collection("clubs").insertOne(doc);
  return { ok: true, clubId };
}

export async function joinClub({ user, clubId }) {
  const db = await getDb();
  const already = await db.collection("clubs").findOne({ "members.userId": String(user.id) });
  if (already) return { ok: false, error: "You are already in a club. Leave it first." };

  const club = await db.collection("clubs").findOne({ clubId });
  if (!club) return { ok: false, error: "Club not found." };
  if ((club.members || []).length >= (club.maxMembers || 20)) {
    return { ok: false, error: "This club is full." };
  }

  const memberTrophies = Number(user.stats?.wins || 0) * 10;
  await db.collection("clubs").updateOne(
    { clubId },
    {
      $push: {
        members: {
          userId: String(user.id),
          username: user.username,
          avatar: user.avatar || "crown",
          role: "member",
          trophies: memberTrophies,
          joinedAt: new Date(),
        },
      },
      $inc: { memberCount: 1, totalTrophies: memberTrophies },
      $set: { updatedAt: new Date() },
    }
  );

  return { ok: true };
}

export async function leaveClub({ userId }) {
  const db = await getDb();
  const club = await db.collection("clubs").findOne({ "members.userId": String(userId) });
  if (!club) return { ok: false, error: "You are not in any club." };

  const remaining = (club.members || []).filter((m) => m.userId !== String(userId));
  if (remaining.length === 0) {
    await db.collection("clubs").deleteOne({ clubId: club.clubId });
    await db.collection("club_messages").deleteMany({ clubId: club.clubId });
    return { ok: true, disbanded: true };
  }

  const nextLeader = club.leaderId === String(userId) ? remaining[0] : null;
  if (nextLeader) nextLeader.role = "leader";
  const nextTotal = remaining.reduce((acc, m) => acc + Number(m.trophies || 0), 0);

  await db.collection("clubs").updateOne(
    { clubId: club.clubId },
    {
      $set: {
        members: remaining,
        memberCount: remaining.length,
        totalTrophies: nextTotal,
        leaderId: nextLeader ? nextLeader.userId : club.leaderId,
        leaderUsername: nextLeader ? nextLeader.username : club.leaderUsername,
        updatedAt: new Date(),
      },
    }
  );
  return { ok: true };
}

export async function addClubTrophiesForWinner(userId, amount = 10) {
  try {
    const db = await getDb();
    await db.collection("clubs").updateOne(
      { "members.userId": String(userId) },
      {
        $inc: { totalTrophies: amount, "members.$.trophies": amount },
        $set: { updatedAt: new Date() },
      }
    );
  } catch {
    // Non-blocking
  }
}

export async function postClubMessage({ user, clubId, text }) {
  const clean = sanitizeText(text, 240);
  if (!clean) return { ok: false, error: "Message cannot be empty." };
  const db = await getDb();
  const club = await db.collection("clubs").findOne({ clubId, "members.userId": String(user.id) });
  if (!club) return { ok: false, error: "You are not a member of this club." };

  const doc = {
    clubId,
    userId: String(user.id),
    username: user.username,
    avatar: user.avatar || "crown",
    text: clean,
    createdAt: new Date(),
  };
  const ins = await db.collection("club_messages").insertOne(doc);
  return { ok: true, id: ins.insertedId.toString() };
}

export async function deleteClubMessage({ userId, messageId }) {
  if (!ObjectId.isValid(messageId)) return { ok: false, error: "Invalid message." };
  const db = await getDb();
  const msg = await db.collection("club_messages").findOne({ _id: new ObjectId(messageId) });
  if (!msg) return { ok: false, error: "Message not found." };

  const club = await db.collection("clubs").findOne({ clubId: msg.clubId });
  const isOwner = String(msg.userId) === String(userId);
  const isLeader = club && String(club.leaderId) === String(userId);
  if (!isOwner && !isLeader) return { ok: false, error: "Not authorized to delete." };

  await db.collection("club_messages").deleteOne({ _id: new ObjectId(messageId) });
  return { ok: true };
}
