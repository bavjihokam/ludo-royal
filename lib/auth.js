// Server-Side Player Authentication & Session Management (Next.js App Router)
import crypto from "crypto";
import { cache } from "react";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  verifySessionToken,
} from "./auth-token.js";

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, 10);
}

export async function verifyPassword(plainPassword, hash) {
  if (!plainPassword || !hash) return false;
  return bcrypt.compare(plainPassword, hash);
}

export function generatePlayerId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return `LR-${code}`;
}

export function sanitizeUser(doc) {
  if (!doc) return null;
  const vipUntil = doc.vipUntil ? new Date(doc.vipUntil) : null;
  return {
    id: String(doc._id),
    userId: String(doc._id),
    playerId: doc.playerId,
    referralCode: doc.referralCode || doc.playerId,
    username: doc.username,
    email: doc.email || null,
    avatar: doc.avatar || "crown",
    role: doc.role || "player",
    stateCode: doc.stateCode || "",
    bio: doc.bio || "",
    isGuest: Boolean(doc.isGuest),
    isBanned: Boolean(doc.isBanned),
    suspendedReason: doc.suspendedReason || "",
    isOnline: Boolean(doc.isOnline),
    isVip: Boolean(vipUntil && vipUntil > new Date()),
    vipUntil: vipUntil ? vipUntil.toISOString() : null,
    equipped: {
      tokenSkin: doc.equipped?.tokenSkin || null,
      diceSkin: doc.equipped?.diceSkin || null,
      boardTheme: doc.equipped?.boardTheme || null,
      profileFrame: doc.equipped?.profileFrame || null,
      animation: doc.equipped?.animation || null,
    },
    lastSeen: doc.lastSeen ? new Date(doc.lastSeen).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    stats: {
      wins: doc.stats?.wins || 0,
      matches: doc.stats?.matches || 0,
      captures: doc.stats?.captures || 0,
      winRate: doc.stats?.winRate || 0,
      points: doc.stats?.points || 0,
    },
    xp: Number(doc.xp || 0),
    level: Number(doc.level || 1),
    badges: Array.isArray(doc.badges) ? doc.badges : [],
    winStreak: Number(doc.winStreak || 0),
    bestWinStreak: Number(doc.bestWinStreak || 0),
    settings: {
      soundEnabled: doc.settings?.soundEnabled !== false,
      musicEnabled: Boolean(doc.settings?.musicEnabled),
      volume: typeof doc.settings?.volume === "number" ? doc.settings.volume : 0.75,
      autoMoveSingle: doc.settings?.autoMoveSingle !== false,
      vibrationEnabled: doc.settings?.vibrationEnabled !== false,
    },
  };
}

export async function setSessionCookie(userDoc) {
  const token = createSessionToken({
    userId: String(userDoc._id),
    playerId: userDoc.playerId,
    username: userDoc.username,
    role: userDoc.role || "player",
    isGuest: Boolean(userDoc.isGuest),
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_COOKIE !== "1",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return token;
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionPayload() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  return verifySessionToken(raw);
}

export const getCurrentUser = cache(async function getCurrentUserImpl() {
  const payload = await getSessionPayload();
  if (!payload || !ObjectId.isValid(payload.userId)) return null;

  try {
    const db = await getDb();
    const doc = await db.collection("users").findOne({ _id: new ObjectId(payload.userId) });
    if (!doc || doc.isBanned) return null;
    return sanitizeUser(doc);
  } catch {
    return null;
  }
});

// Zero-DB-query HMAC-verified session helper for high-frequency gameplay actions (roll, move, live sync)
export async function requireSessionFast() {
  const payload = await getSessionPayload();
  if (!payload || !ObjectId.isValid(payload.userId)) {
    throw new Error("AUTH_REQUIRED");
  }
  return {
    id: String(payload.userId),
    userId: String(payload.userId),
    playerId: payload.playerId,
    username: payload.username,
    role: payload.role || "player",
    isGuest: Boolean(payload.isGuest),
  };
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("AUTH_REQUIRED");
  }
  return user;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("AUTH_REQUIRED");
  }
  if (user.role !== "admin") {
    throw new Error("ADMIN_REQUIRED");
  }
  return user;
}
