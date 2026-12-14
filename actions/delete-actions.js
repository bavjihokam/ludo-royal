"use server";

// Centralized Safe Delete Server Actions (Admin Panel + Player App)
// Every Admin delete is RBAC-checked & immutably audit-logged.
// Every Player delete strictly enforces resource ownership.
import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { clearSessionCookie, requireUser } from "@/lib/auth";
import { logAdminAudit, requireAdminPermission } from "@/lib/admin-auth";

function formatErr(err) {
  if (err.message === "ADMIN_AUTH_REQUIRED") return "Administrator sign-in required.";
  if (err.message === "AUTH_REQUIRED") return "Please sign in first.";
  if (err.message?.startsWith("FORBIDDEN_PERMISSION:")) {
    return `Access Denied: Missing permission (${err.message.split(":")[1]}).`;
  }
  return err.message || "Delete failed.";
}

// =========================================================================
// ADMIN PANEL DELETE ACTIONS (RBAC PROTECTED + IMMUTABLE AUDIT LOGGED)
// =========================================================================

export async function deleteUserAdminAction(userId) {
  try {
    const admin = await requireAdminPermission("users:manage");
    if (!ObjectId.isValid(String(userId))) return { ok: false, error: "Invalid user ID." };

    const db = await getDb();
    const uid = String(userId);
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(uid) });
    if (!userDoc) return { ok: false, error: "User not found." };

    await Promise.all([
      db.collection("users").deleteOne({ _id: new ObjectId(uid) }),
      db.collection("wallets").deleteOne({ userId: uid }),
      db.collection("wallet_transactions").deleteMany({ userId: uid }),
      db.collection("user_inventory").deleteMany({ userId: uid }),
      db.collection("reward_claims").deleteMany({ userId: uid }),
      db.collection("spin_history").deleteMany({ userId: uid }),
      db.collection("notifications").deleteMany({ userId: uid }),
      db.collection("game_history").deleteMany({ userId: uid }),
      db.collection("leaderboard").deleteMany({ userId: uid }),
      db.collection("friendships").deleteMany({ $or: [{ requesterId: uid }, { recipientId: uid }] }),
    ]);

    await logAdminAudit({
      admin,
      action: "USER_DELETED",
      targetType: "user",
      targetId: uid,
      reason: `Deleted user ${userDoc.username} (${userDoc.playerId})`,
      metadata: { username: userDoc.username, playerId: userDoc.playerId },
    });

    revalidatePath("/admin/users");
    revalidatePath("/admin/dashboard");
    revalidatePath("/leaderboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteMatchAdminAction(matchId) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const mid = String(matchId || "").trim();
    if (!mid) return { ok: false, error: "Invalid match ID." };

    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: mid });
    if (!matchDoc) return { ok: false, error: "Match not found." };

    await Promise.all([
      db.collection("matches").deleteOne({ matchId: mid }),
      db.collection("game_events").deleteMany({ matchId: mid }),
      db.collection("dice_audit_logs").deleteMany({ matchId: mid }),
      matchDoc.roomCode
        ? db.collection("rooms").deleteOne({ roomCode: matchDoc.roomCode, matchId: mid })
        : Promise.resolve(),
    ]);

    await logAdminAudit({
      admin,
      action: "MATCH_DELETED",
      targetType: "match",
      targetId: mid,
      reason: `Deleted match ${mid}`,
      metadata: { mode: matchDoc.mode, status: matchDoc.status },
    });

    revalidatePath("/admin/matches");
    revalidatePath("/admin/matches/live");
    revalidatePath("/admin/test-rooms");
    revalidatePath("/admin/dashboard");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteTestRoomAdminAction(matchId) {
  try {
    const admin = await requireAdminPermission("test_rooms:manage");
    const mid = String(matchId || "").trim();
    if (!mid) return { ok: false, error: "Invalid test match ID." };

    const db = await getDb();
    const matchDoc = await db.collection("matches").findOne({ matchId: mid, isTestRoom: true });
    if (!matchDoc) return { ok: false, error: "Test room match not found." };

    await Promise.all([
      db.collection("matches").deleteOne({ matchId: mid }),
      db.collection("game_events").deleteMany({ matchId: mid }),
      db.collection("dice_audit_logs").deleteMany({ matchId: mid }),
      matchDoc.roomCode
        ? db.collection("rooms").deleteOne({ roomCode: matchDoc.roomCode })
        : Promise.resolve(),
    ]);

    await logAdminAudit({
      admin,
      action: "TEST_ROOM_DELETED",
      targetType: "test_room",
      targetId: mid,
      reason: `Deleted test room ${matchDoc.roomCode || mid}`,
    });

    revalidatePath("/admin/test-rooms");
    revalidatePath("/admin/dice-testing");
    revalidatePath("/admin/matches");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteTournamentAdminAction(tournamentId) {
  try {
    const admin = await requireAdminPermission("matches:moderate");
    const tid = String(tournamentId || "").trim();
    if (!tid) return { ok: false, error: "Invalid tournament ID." };

    const db = await getDb();
    const res = await db.collection("tournaments").deleteOne({ tournamentId: tid });
    if (res.deletedCount === 0) return { ok: false, error: "Tournament not found." };

    await logAdminAudit({
      admin,
      action: "TOURNAMENT_DELETED",
      targetType: "tournament",
      targetId: tid,
      reason: `Deleted tournament ${tid}`,
    });

    revalidatePath("/admin/tournaments");
    revalidatePath("/tournaments");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deletePaymentOrderAdminAction(orderId) {
  try {
    const admin = await requireAdminPermission("payments:refund");
    const oid = String(orderId || "").trim();
    if (!oid) return { ok: false, error: "Invalid order ID." };

    const db = await getDb();
    const orderDoc = await db.collection("payment_orders").findOne({ orderId: oid });
    if (!orderDoc) return { ok: false, error: "Payment order not found." };

    await Promise.all([
      db.collection("payment_orders").deleteOne({ orderId: oid }),
      db.collection("payment_webhooks").deleteMany({ orderId: oid }),
    ]);

    await logAdminAudit({
      admin,
      action: "PAYMENT_ORDER_DELETED",
      targetType: "payment_order",
      targetId: oid,
      reason: `Deleted payment order ${oid} (status: ${orderDoc.status}, ₹${orderDoc.amountInr})`,
      metadata: { status: orderDoc.status, amountInr: orderDoc.amountInr },
    });

    revalidatePath("/admin/payments");
    revalidatePath("/payments");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteRewardAdminAction(rewardKey) {
  try {
    const admin = await requireAdminPermission("rewards:manage");
    const key = String(rewardKey || "").trim();
    if (!key) return { ok: false, error: "Invalid reward key." };

    const db = await getDb();
    const res = await db.collection("rewards").deleteOne({ rewardKey: key });
    if (res.deletedCount === 0) return { ok: false, error: "Reward not found." };

    await logAdminAudit({
      admin,
      action: "REWARD_DELETED",
      targetType: "reward",
      targetId: key,
      reason: `Deleted reward ${key}`,
    });

    revalidatePath("/admin/rewards");
    revalidatePath("/rewards");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteStoreProductAdminAction(productId) {
  try {
    const admin = await requireAdminPermission("store:manage");
    const pid = String(productId || "").trim();
    if (!pid) return { ok: false, error: "Invalid product ID." };

    const db = await getDb();
    const res = await db.collection("store_products").deleteOne({ productId: pid });
    if (res.deletedCount === 0) return { ok: false, error: "Product not found." };

    await logAdminAudit({
      admin,
      action: "STORE_PRODUCT_DELETED",
      targetType: "store_product",
      targetId: pid,
      reason: `Deleted store product ${pid}`,
    });

    revalidatePath("/admin/store");
    revalidatePath("/store");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteReportAdminAction(reportId) {
  try {
    const admin = await requireAdminPermission("reports:manage");
    if (!ObjectId.isValid(String(reportId))) return { ok: false, error: "Invalid report ID." };

    const db = await getDb();
    const oid = new ObjectId(String(reportId));
    await Promise.all([
      db.collection("reported_players").deleteOne({ _id: oid }),
      db.collection("reports").deleteOne({ _id: oid }),
    ]);

    await logAdminAudit({
      admin,
      action: "REPORT_DELETED",
      targetType: "report",
      targetId: String(reportId),
      reason: "Deleted player report",
    });

    revalidatePath("/admin/reports");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteAdminUserAction(adminId) {
  try {
    const admin = await requireAdminPermission("roles:manage");
    if (!ObjectId.isValid(String(adminId))) return { ok: false, error: "Invalid admin ID." };
    if (String(adminId) === String(admin.id)) {
      return { ok: false, error: "You cannot delete your own active Super Admin account." };
    }

    const db = await getDb();
    const target = await db.collection("admin_users").findOne({ _id: new ObjectId(String(adminId)) });
    if (!target) return { ok: false, error: "Admin user not found." };

    await db.collection("admin_users").deleteOne({ _id: new ObjectId(String(adminId)) });

    await logAdminAudit({
      admin,
      action: "ADMIN_USER_DELETED",
      targetType: "admin_user",
      targetId: String(adminId),
      reason: `Deleted admin ${target.username} (${target.roleKey})`,
    });

    revalidatePath("/admin/roles");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

// =========================================================================
// PLAYER APP DELETE ACTIONS (STRICT OWNERSHIP ENFORCED)
// =========================================================================

export async function deleteGameHistoryItemAction(historyId) {
  try {
    const user = await requireUser();
    if (!ObjectId.isValid(String(historyId))) return { ok: false, error: "Invalid history ID." };

    const db = await getDb();
    await db.collection("game_history").deleteOne({
      _id: new ObjectId(String(historyId)),
      userId: user.id,
    });
    revalidatePath("/history");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function clearAllGameHistoryAction() {
  try {
    const user = await requireUser();
    const db = await getDb();
    await db.collection("game_history").deleteMany({ userId: user.id });
    revalidatePath("/history");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function clearMyNotificationsAction() {
  try {
    const user = await requireUser();
    const db = await getDb();
    await db.collection("notifications").deleteMany({ userId: user.id });
    revalidatePath("/");
    revalidatePath("/settings");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteMyChatMessageAction({ channelType, channelId, messageId }) {
  try {
    const user = await requireUser();
    const type = channelType === "room" ? "room" : channelType === "match" ? "match" : null;
    const cid = type === "room" ? String(channelId || "").toUpperCase() : String(channelId || "");
    const mid = String(messageId || "").trim();
    if (!type || !cid || !mid) return { ok: false, error: "Invalid message target." };

    const db = await getDb();
    const col = type === "room" ? "rooms" : "matches";
    const filter = type === "room" ? { roomCode: cid } : { matchId: cid };

    await db.collection(col).updateOne(filter, {
      $pull: { chatMessages: { id: mid, userId: String(user.id) } },
    });

    return { ok: true, messageId: mid };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteHostedRoomAction(roomCodeRaw) {
  try {
    const user = await requireUser();
    const code = String(roomCodeRaw || "").trim().toUpperCase();
    if (!code) return { ok: false, error: "Invalid room code." };

    const db = await getDb();
    const res = await db.collection("rooms").deleteOne({
      roomCode: code,
      hostId: user.id,
      status: "waiting",
    });
    if (res.deletedCount === 0) {
      return { ok: false, error: "Only the room host can delete a waiting room." };
    }
    revalidatePath("/lobby");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}

export async function deleteMyAccountAction() {
  try {
    const user = await requireUser();
    const db = await getDb();
    const uid = String(user.id);

    await Promise.all([
      db.collection("users").deleteOne({ _id: new ObjectId(uid) }),
      db.collection("wallets").deleteOne({ userId: uid }),
      db.collection("wallet_transactions").deleteMany({ userId: uid }),
      db.collection("user_inventory").deleteMany({ userId: uid }),
      db.collection("reward_claims").deleteMany({ userId: uid }),
      db.collection("spin_history").deleteMany({ userId: uid }),
      db.collection("notifications").deleteMany({ userId: uid }),
      db.collection("game_history").deleteMany({ userId: uid }),
      db.collection("leaderboard").deleteMany({ userId: uid }),
      db.collection("friendships").deleteMany({ $or: [{ requesterId: uid }, { recipientId: uid }] }),
    ]);

    await clearSessionCookie();
    revalidatePath("/");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatErr(err) };
  }
}
