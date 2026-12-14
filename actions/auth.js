"use server";

import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import {
  clearSessionCookie,
  generatePlayerId,
  getCurrentUser,
  hashPassword,
  requireUser,
  sanitizeUser,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import {
  validateAvatar,
  validateEmail,
  validatePassword,
  validateUsername,
} from "@/lib/validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { getOrCreateGameWallet } from "@/lib/wallet-service";
import { applyReferralBonus } from "@/lib/rewards-service";

async function createUniquePlayerId(db) {
  for (let i = 0; i < 8; i++) {
    const pid = generatePlayerId();
    const exists = await db.collection("users").findOne({ playerId: pid });
    if (!exists) return pid;
  }
  return `LR-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

export async function registerAction(formData) {
  try {
    const usernameRaw = formData.get("username");
    const emailRaw = formData.get("email");
    const passwordRaw = formData.get("password");
    const avatarRaw = formData.get("avatar") || "crown";

    const uCheck = validateUsername(usernameRaw);
    if (!uCheck.ok) return { ok: false, error: uCheck.error };

    const eCheck = validateEmail(emailRaw);
    if (!eCheck.ok) return { ok: false, error: eCheck.error };

    const pCheck = validatePassword(passwordRaw);
    if (!pCheck.ok) return { ok: false, error: pCheck.error };

    const rl = checkRateLimit(`reg:${eCheck.value}`, 8, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many registration attempts. Please wait a minute." };

    const db = await getDb();
    const users = db.collection("users");

    const existing = await users.findOne({
      $or: [
        { usernameLower: uCheck.value.toLowerCase() },
        { emailLower: eCheck.value },
      ],
    });
    if (existing) {
      if (existing.emailLower === eCheck.value) {
        return { ok: false, error: "An account with this email already exists." };
      }
      return { ok: false, error: "That username is already taken." };
    }

    const passwordHash = await hashPassword(pCheck.value);
    const playerId = await createUniquePlayerId(db);
    const now = new Date();

    // First registered user can automatically become admin if ADMIN_EMAIL matches
    const isDesignatedAdmin =
      process.env.ADMIN_EMAIL &&
      eCheck.value === process.env.ADMIN_EMAIL.trim().toLowerCase();

    const userDoc = {
      playerId,
      referralCode: playerId,
      referredBy: String(formData.get("referralCode") || "").trim().toUpperCase() || null,
      username: uCheck.value,
      usernameLower: uCheck.value.toLowerCase(),
      email: eCheck.value,
      emailLower: eCheck.value,
      passwordHash,
      avatar: validateAvatar(avatarRaw),
      role: isDesignatedAdmin ? "admin" : "player",
      isGuest: false,
      isBanned: false,
      isOnline: true,
      lastSeen: now,
      equipped: {
        tokenSkin: null,
        diceSkin: null,
        boardTheme: null,
        profileFrame: null,
        animation: null,
      },
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      settings: {
        soundEnabled: true,
        musicEnabled: false,
        volume: 0.75,
        autoMoveSingle: true,
        vibrationEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    };

    const inserted = await users.insertOne(userDoc);
    userDoc._id = inserted.insertedId;

    // Provision isolated Game Wallet welcome bonus & referral bonus
    await getOrCreateGameWallet(String(userDoc._id));
    if (userDoc.referredBy) {
      await applyReferralBonus({ newUserId: String(userDoc._id), referralCode: userDoc.referredBy });
    }

    await setSessionCookie(userDoc);
    revalidatePath("/");
    return { ok: true, user: sanitizeUser(userDoc) };
  } catch (err) {
    console.error("[registerAction]", err.message);
    if (err.code === 11000) {
      return { ok: false, error: "Username or email is already in use." };
    }
    return { ok: false, error: err.message || "Registration failed." };
  }
}

export async function loginAction(formData) {
  try {
    const identifier = String(formData.get("identifier") || "").trim();
    const password = String(formData.get("password") || "");

    if (!identifier || !password) {
      return { ok: false, error: "Please enter your username/email and password." };
    }

    const lower = identifier.toLowerCase();
    const rl = checkRateLimit(`login:${lower}`, 12, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many login attempts. Try again shortly." };

    const db = await getDb();
    const users = db.collection("users");
    const doc = await users.findOne({
      $or: [{ emailLower: lower }, { usernameLower: lower }],
    });

    if (!doc || !doc.passwordHash) {
      return { ok: false, error: "Invalid credentials." };
    }
    if (doc.isBanned) {
      return { ok: false, error: "This account has been suspended by an administrator." };
    }

    const valid = await verifyPassword(password, doc.passwordHash);
    if (!valid) {
      return { ok: false, error: "Invalid credentials." };
    }

    const now = new Date();
    await users.updateOne(
      { _id: doc._id },
      { $set: { isOnline: true, lastSeen: now, updatedAt: now } }
    );

    await setSessionCookie(doc);
    revalidatePath("/");
    return { ok: true, user: sanitizeUser({ ...doc, isOnline: true, lastSeen: now }) };
  } catch (err) {
    console.error("[loginAction]", err.message);
    return { ok: false, error: err.message || "Login failed." };
  }
}

export async function guestLoginAction() {
  try {
    const db = await getDb();
    const users = db.collection("users");

    const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const username = `RoyalGuest_${suffix}`;
    const playerId = await createUniquePlayerId(db);
    const now = new Date();

    const userDoc = {
      playerId,
      username,
      usernameLower: username.toLowerCase(),
      avatar: "crown",
      role: "player",
      isGuest: true,
      isBanned: false,
      isOnline: true,
      lastSeen: now,
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      settings: {
        soundEnabled: true,
        musicEnabled: false,
        volume: 0.75,
        autoMoveSingle: true,
        vibrationEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    };

    const inserted = await users.insertOne(userDoc);
    userDoc._id = inserted.insertedId;

    await setSessionCookie(userDoc);
    revalidatePath("/");
    return { ok: true, user: sanitizeUser(userDoc) };
  } catch (err) {
    console.error("[guestLoginAction]", err.message);
    return { ok: false, error: err.message || "Guest login failed." };
  }
}

export async function logoutAction() {
  try {
    const user = await getCurrentUser();
    if (user && ObjectId.isValid(user.id)) {
      const db = await getDb();
      await db.collection("users").updateOne(
        { _id: new ObjectId(user.id) },
        { $set: { isOnline: false, lastSeen: new Date() } }
      );
    }
  } catch {
    // Always clear cookie even if DB is momentarily unavailable
  }
  await clearSessionCookie();
  revalidatePath("/");
  return { ok: true };
}

export async function updateProfileAction(formData) {
  try {
    const user = await requireUser();
    const usernameRaw = formData.get("username");
    const avatarRaw = formData.get("avatar");
    const stateCodeRaw = String(formData.get("stateCode") || "").trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);
    const bioRaw = String(formData.get("bio") || "").trim().slice(0, 80);

    const uCheck = validateUsername(usernameRaw);
    if (!uCheck.ok) return { ok: false, error: uCheck.error };

    const avatar = validateAvatar(avatarRaw);
    const db = await getDb();
    const users = db.collection("users");

    if (uCheck.value.toLowerCase() !== user.username.toLowerCase()) {
      const taken = await users.findOne({
        usernameLower: uCheck.value.toLowerCase(),
        _id: { $ne: new ObjectId(user.id) },
      });
      if (taken) return { ok: false, error: "Username is already taken." };
    }

    const updated = await users.findOneAndUpdate(
      { _id: new ObjectId(user.id) },
      {
        $set: {
          username: uCheck.value,
          usernameLower: uCheck.value.toLowerCase(),
          avatar,
          stateCode: stateCodeRaw,
          bio: bioRaw,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    await setSessionCookie(updated);
    revalidatePath("/");
    revalidatePath("/profile");
    revalidatePath("/leaderboard");
    return { ok: true, user: sanitizeUser(updated) };
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please log in first." : err.message };
  }
}

export async function updateSettingsAction(settingsInput) {
  try {
    const user = await requireUser();
    const nextSettings = {
      soundEnabled: Boolean(settingsInput.soundEnabled),
      musicEnabled: Boolean(settingsInput.musicEnabled),
      volume: Math.max(0, Math.min(1, Number(settingsInput.volume ?? 0.75))),
      autoMoveSingle: Boolean(settingsInput.autoMoveSingle),
      vibrationEnabled: Boolean(settingsInput.vibrationEnabled),
    };

    const db = await getDb();
    await db.collection("users").updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { settings: nextSettings, updatedAt: new Date() } }
    );

    revalidatePath("/settings");
    return { ok: true, settings: nextSettings };
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please log in first." : err.message };
  }
}
