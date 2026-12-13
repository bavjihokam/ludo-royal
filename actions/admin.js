"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/auth";
import { sanitizeText } from "@/lib/validation";

export async function toggleUserBanAction(targetUserId) {
  try {
    const admin = await requireAdmin();
    if (!ObjectId.isValid(targetUserId)) return { ok: false, error: "Invalid user ID." };
    if (targetUserId === admin.id) return { ok: false, error: "You cannot suspend your own account." };

    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: new ObjectId(targetUserId) });
    if (!user) return { ok: false, error: "User not found." };

    const nextBanned = !user.isBanned;
    await db.collection("users").updateOne(
      { _id: user._id },
      { $set: { isBanned: nextBanned, isOnline: nextBanned ? false : user.isOnline, updatedAt: new Date() } }
    );

    revalidatePath("/admin");
    return { ok: true, isBanned: nextBanned };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function updateUserRoleAction(targetUserId, role) {
  try {
    const admin = await requireAdmin();
    if (!ObjectId.isValid(targetUserId)) return { ok: false, error: "Invalid user ID." };
    if (targetUserId === admin.id) return { ok: false, error: "Cannot change your own role here." };
    const nextRole = role === "admin" ? "admin" : "player";

    const db = await getDb();
    await db.collection("users").updateOne(
      { _id: new ObjectId(targetUserId) },
      { $set: { role: nextRole, updatedAt: new Date() } }
    );

    revalidatePath("/admin");
    return { ok: true, role: nextRole };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function resolveReportAction(reportId, status, note = "") {
  try {
    await requireAdmin();
    if (!ObjectId.isValid(reportId)) return { ok: false, error: "Invalid report ID." };
    const cleanStatus = ["open", "reviewed", "resolved", "dismissed"].includes(status)
      ? status
      : "resolved";

    const db = await getDb();
    await db.collection("reports").updateOne(
      { _id: new ObjectId(reportId) },
      {
        $set: {
          status: cleanStatus,
          resolutionNote: sanitizeText(note, 200),
          updatedAt: new Date(),
        },
      }
    );

    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function terminateMatchAction(matchId) {
  try {
    await requireAdmin();
    const db = await getDb();
    await db.collection("matches").updateOne(
      { matchId },
      {
        $set: {
          status: "abandoned",
          "gameState.status": "finished",
          "gameState.phase": "FINISHED",
          "gameState.lastEvent": {
            type: "ADMIN_STOP",
            message: "Match terminated by administrator.",
            timestamp: Date.now(),
          },
          updatedAt: new Date(),
        },
      }
    );
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
