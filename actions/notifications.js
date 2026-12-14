"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireSessionFast, requireUser } from "@/lib/auth";
import { claimDailyMission } from "@/lib/missions-service";

export async function fetchMyNotificationsAction() {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    const docs = await db
      .collection("notifications")
      .find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    const items = docs.map((n) => ({
      id: String(n._id),
      type: n.type || "info",
      title: n.title || "Notification",
      body: n.body || "",
      data: n.data || {},
      read: Boolean(n.read),
      createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
    }));

    const unreadCount = items.filter((i) => !i.read).length;
    return { ok: true, items, unreadCount };
  } catch (err) {
    return { ok: false, items: [], unreadCount: 0, error: err.message };
  }
}

export async function markNotificationsReadAction() {
  try {
    const user = await requireSessionFast();
    const db = await getDb();
    await db
      .collection("notifications")
      .updateMany({ userId: user.id, read: { $ne: true } }, { $set: { read: true } });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function deleteSingleNotificationAction(notificationId) {
  try {
    const user = await requireSessionFast();
    if (!ObjectId.isValid(String(notificationId))) return { ok: false, error: "Invalid ID." };
    const db = await getDb();
    await db.collection("notifications").deleteOne({
      _id: new ObjectId(String(notificationId)),
      userId: user.id,
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function claimDailyMissionAction(missionKey) {
  try {
    const user = await requireUser();
    const res = await claimDailyMission(user.id, missionKey);
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
      revalidatePath("/profile");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
