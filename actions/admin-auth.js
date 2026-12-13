"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/mongodb";
import {
  clearAdminSessionCookie,
  getCurrentAdmin,
  logAdminAudit,
  sanitizeAdmin,
  setAdminSessionCookie,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";
import { checkRateLimit } from "@/lib/rate-limit";

export async function adminLoginAction(formData) {
  try {
    await ensureDefaultPlatformData();

    const identifier = String(formData.get("identifier") || "").trim().toLowerCase();
    const password = String(formData.get("password") || "");

    if (!identifier || !password) {
      return { ok: false, error: "Admin username/email and password are required." };
    }

    const rl = checkRateLimit(`admin_login:${identifier}`, 8, 60_000);
    if (!rl.ok) {
      return { ok: false, error: "Too many admin login attempts. Please wait a minute." };
    }

    const db = await getDb();
    const doc = await db.collection("admin_users").findOne({
      $or: [{ emailLower: identifier }, { usernameLower: identifier }],
    });

    if (!doc || !doc.passwordHash) {
      return { ok: false, error: "Invalid administrator credentials." };
    }
    if (doc.active === false) {
      return { ok: false, error: "This administrator account is disabled." };
    }

    const valid = await verifyAdminPassword(password, doc.passwordHash);
    if (!valid) {
      return { ok: false, error: "Invalid administrator credentials." };
    }

    const now = new Date();
    await db.collection("admin_users").updateOne(
      { _id: doc._id },
      { $set: { lastLoginAt: now, updatedAt: now } }
    );

    await setAdminSessionCookie(doc);
    const sanitized = sanitizeAdmin({ ...doc, lastLoginAt: now });

    await logAdminAudit({
      admin: sanitized,
      action: "ADMIN_LOGIN",
      targetType: "admin_session",
      targetId: sanitized.id,
      reason: "Admin console login",
    });

    revalidatePath("/admin");
    return { ok: true, admin: sanitized };
  } catch (err) {
    console.error("[adminLoginAction]", err.message);
    return { ok: false, error: err.message || "Admin login failed." };
  }
}

export async function adminLogoutAction() {
  try {
    const admin = await getCurrentAdmin();
    if (admin) {
      await logAdminAudit({
        admin,
        action: "ADMIN_LOGOUT",
        targetType: "admin_session",
        targetId: admin.id,
      });
    }
  } catch {
    // Always clear cookie
  }
  await clearAdminSessionCookie();
  revalidatePath("/admin");
  return { ok: true };
}
