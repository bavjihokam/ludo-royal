"use server";

import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { logAdminAudit, requireAdminPermission } from "@/lib/admin-auth";
import { getDb } from "@/lib/mongodb";
import { normalizePromoCode, redeemPromoCode } from "@/lib/promo-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/validation";

export async function redeemPromoCodeAction(code) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`promo:${user.id}`, 8, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many promo attempts. Please wait a minute." };

    const res = await redeemPromoCode({ userId: user.id, username: user.username, code });
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
      revalidatePath("/admin/promos");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}

export async function createPromoCodeAction(formData) {
  try {
    const admin = await requireAdminPermission("rewards:manage");
    const code = normalizePromoCode(formData.get("code"));
    const coins = Math.max(10, Math.min(100000, Number(formData.get("coins")) || 500));
    const maxUses = Math.max(1, Math.min(100000, Number(formData.get("maxUses")) || 100));
    const note = sanitizeText(formData.get("note") || "", 120);
    const expiresRaw = String(formData.get("expiresAt") || "").trim();
    const expiresAt = expiresRaw ? new Date(expiresRaw) : null;

    if (code.length < 3) return { ok: false, error: "Promo code must be at least 3 letters/numbers." };

    const db = await getDb();
    const existing = await db.collection("promo_codes").findOne({ code });
    if (existing) return { ok: false, error: `Promo code "${code}" already exists.` };

    const now = new Date();
    await db.collection("promo_codes").insertOne({
      code,
      coins,
      maxUses,
      usedCount: 0,
      active: true,
      expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
      note,
      createdBy: admin.username,
      createdAt: now,
      updatedAt: now,
    });

    await logAdminAudit({
      admin,
      action: "CREATE_PROMO_CODE",
      targetType: "promo_code",
      targetId: code,
      metadata: { coins, maxUses, note },
    });

    revalidatePath("/admin/promos");
    return { ok: true, message: `Promo code ${code} created!` };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function togglePromoCodeAction(id, nextActive) {
  try {
    const admin = await requireAdminPermission("rewards:manage");
    if (!ObjectId.isValid(id)) return { ok: false, error: "Invalid promo ID." };
    const db = await getDb();
    await db.collection("promo_codes").updateOne(
      { _id: new ObjectId(id) },
      { $set: { active: Boolean(nextActive), updatedAt: new Date() } }
    );
    await logAdminAudit({
      admin,
      action: "TOGGLE_PROMO_CODE",
      targetType: "promo_code",
      targetId: id,
      metadata: { active: Boolean(nextActive) },
    });
    revalidatePath("/admin/promos");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function deletePromoCodeAction(id) {
  try {
    const admin = await requireAdminPermission("rewards:manage");
    if (!ObjectId.isValid(id)) return { ok: false, error: "Invalid promo ID." };
    const db = await getDb();
    const doc = await db.collection("promo_codes").findOne({ _id: new ObjectId(id) });
    if (!doc) return { ok: false, error: "Promo code not found." };
    await db.collection("promo_codes").deleteOne({ _id: new ObjectId(id) });
    await logAdminAudit({
      admin,
      action: "DELETE_PROMO_CODE",
      targetType: "promo_code",
      targetId: doc.code,
      metadata: { id },
    });
    revalidatePath("/admin/promos");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
