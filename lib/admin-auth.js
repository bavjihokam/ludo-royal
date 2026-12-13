// Isolated Admin Authentication, RBAC Enforcement & Immutable Audit Logging
import bcrypt from "bcryptjs";
import { cache } from "react";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { hasPermission } from "./admin-rbac.js";
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from "./admin-token.js";

export {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  createAdminSessionToken,
  verifyAdminSessionToken,
};

export function sanitizeAdmin(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    adminId: String(doc._id),
    username: doc.username,
    email: doc.email,
    roleKey: doc.roleKey,
    active: doc.active !== false,
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

export async function setAdminSessionCookie(adminDoc) {
  const token = createAdminSessionToken(adminDoc);
  const store = await cookies();
  store.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_COOKIE !== "1",
    path: "/",
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
  return token;
}

export async function clearAdminSessionCookie() {
  const store = await cookies();
  store.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export const getCurrentAdmin = cache(async function getCurrentAdminImpl() {
  const store = await cookies();
  const raw = store.get(ADMIN_COOKIE_NAME)?.value;
  const payload = verifyAdminSessionToken(raw);
  if (!payload || !ObjectId.isValid(payload.adminId)) return null;

  try {
    const db = await getDb();
    const doc = await db.collection("admin_users").findOne({ _id: new ObjectId(payload.adminId) });
    if (!doc || doc.active === false) return null;
    return sanitizeAdmin(doc);
  } catch {
    return null;
  }
});

export async function requireAdminSession() {
  const admin = await getCurrentAdmin();
  if (!admin) throw new Error("ADMIN_AUTH_REQUIRED");
  return admin;
}

export async function requireAdminPermission(permission) {
  const admin = await requireAdminSession();
  if (!hasPermission(admin, permission)) {
    throw new Error(`FORBIDDEN_PERMISSION:${permission}`);
  }
  return admin;
}

export async function verifyAdminPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

export async function hashAdminPassword(plain) {
  return bcrypt.hash(plain, 10);
}

// Immutable Append-Only Admin Audit Log
export async function logAdminAudit({
  admin,
  action,
  targetType = "system",
  targetId = "",
  reason = "",
  metadata = {},
}) {
  try {
    const db = await getDb();
    await db.collection("admin_audit_logs").insertOne({
      adminId: admin?.id || admin?.adminId || "system",
      adminUsername: admin?.username || "system",
      adminRole: admin?.roleKey || "SYSTEM",
      action: String(action),
      targetType: String(targetType),
      targetId: String(targetId || ""),
      reason: String(reason || "").slice(0, 300),
      metadata,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("[AdminAuditLog Error]", err.message);
  }
}
