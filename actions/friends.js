"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/validation";

function makePairKey(idA, idB) {
  return [String(idA), String(idB)].sort().join("::");
}

export async function searchPlayersAction(queryRaw) {
  try {
    const user = await requireUser();
    const q = sanitizeText(queryRaw || "", 32);
    if (q.length < 2) return { ok: true, players: [] };

    const db = await getDb();
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");

    const docs = await db
      .collection("users")
      .find({
        _id: { $ne: new ObjectId(user.id) },
        isBanned: { $ne: true },
        $or: [{ username: regex }, { playerId: regex }],
      })
      .project({
        username: 1,
        playerId: 1,
        avatar: 1,
        isOnline: 1,
        stats: 1,
      })
      .limit(15)
      .toArray();

    return {
      ok: true,
      players: docs.map((d) => ({
        userId: String(d._id),
        username: d.username,
        playerId: d.playerId,
        avatar: d.avatar || "crown",
        isOnline: Boolean(d.isOnline),
        wins: d.stats?.wins || 0,
        matches: d.stats?.matches || 0,
      })),
    };
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please log in." : err.message };
  }
}

export async function sendFriendRequestAction(targetUserId) {
  try {
    const user = await requireUser();
    if (!ObjectId.isValid(targetUserId) || targetUserId === user.id) {
      return { ok: false, error: "Invalid player selected." };
    }

    const rl = checkRateLimit(`fr:${user.id}`, 20, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many friend requests. Please wait." };

    const db = await getDb();
    const target = await db.collection("users").findOne({ _id: new ObjectId(targetUserId) });
    if (!target || target.isBanned) return { ok: false, error: "Player not found." };

    const pairKey = makePairKey(user.id, targetUserId);
    const existing = await db.collection("friendships").findOne({ pairKey });

    if (existing) {
      if (existing.status === "accepted") return { ok: false, error: "You are already friends." };
      if (existing.status === "pending") return { ok: false, error: "Friend request already pending." };
      // Re-open rejected request
      await db.collection("friendships").updateOne(
        { _id: existing._id },
        {
          $set: {
            requesterId: user.id,
            recipientId: targetUserId,
            status: "pending",
            updatedAt: new Date(),
          },
        }
      );
    } else {
      await db.collection("friendships").insertOne({
        pairKey,
        requesterId: user.id,
        recipientId: targetUserId,
        status: "pending",
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    const notif = {
      userId: targetUserId,
      type: "friend_request",
      title: "New Friend Request",
      body: `${user.username} (${user.playerId}) sent you a friend request!`,
      data: { fromUserId: user.id, fromUsername: user.username },
      read: false,
      createdAt: new Date(),
    };
    const ins = await db.collection("notifications").insertOne(notif);

    if (global._ludoRoyalIO) {
      global._ludoRoyalIO.to(`user:${targetUserId}`).emit("notification:new", {
        ...notif,
        id: String(ins.insertedId),
        createdAt: notif.createdAt.toISOString(),
      });
    }

    revalidatePath("/friends");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function respondFriendRequestAction(friendshipId, decision) {
  try {
    const user = await requireUser();
    if (!ObjectId.isValid(friendshipId)) return { ok: false, error: "Invalid request." };
    const status = decision === "accepted" ? "accepted" : "rejected";

    const db = await getDb();
    const doc = await db.collection("friendships").findOne({ _id: new ObjectId(friendshipId) });
    if (!doc || doc.recipientId !== user.id) {
      return { ok: false, error: "Friend request not found." };
    }

    await db.collection("friendships").updateOne(
      { _id: doc._id },
      { $set: { status, updatedAt: new Date() } }
    );

    if (status === "accepted") {
      const notif = {
        userId: doc.requesterId,
        type: "system",
        title: "Friend Request Accepted",
        body: `${user.username} accepted your friend request!`,
        data: { friendUserId: user.id },
        read: false,
        createdAt: new Date(),
      };
      await db.collection("notifications").insertOne(notif);
      if (global._ludoRoyalIO) {
        global._ludoRoyalIO.to(`user:${doc.requesterId}`).emit("notification:new", {
          ...notif,
          createdAt: notif.createdAt.toISOString(),
        });
      }
    }

    revalidatePath("/friends");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function removeFriendAction(friendshipId) {
  try {
    const user = await requireUser();
    if (!ObjectId.isValid(friendshipId)) return { ok: false, error: "Invalid friend record." };

    const db = await getDb();
    await db.collection("friendships").deleteOne({
      _id: new ObjectId(friendshipId),
      $or: [{ requesterId: user.id }, { recipientId: user.id }],
    });

    revalidatePath("/friends");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function markNotificationsReadAction() {
  try {
    const user = await requireUser();
    const db = await getDb();
    await db
      .collection("notifications")
      .updateMany({ userId: user.id, read: false }, { $set: { read: true } });
    revalidatePath("/friends");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
