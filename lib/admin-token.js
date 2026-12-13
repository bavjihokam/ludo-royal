// Pure Node HMAC-SHA256 Signed Admin Session Token Utilities (Shared by Next.js & Socket.IO)
import crypto from "crypto";

export const ADMIN_COOKIE_NAME = "ludo_royal_admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8; // 8 hours strict expiry

function getAdminSecret() {
  const base = process.env.ADMIN_AUTH_SECRET || process.env.AUTH_SECRET;
  if (base && base.length >= 16) return `admin::${base}`;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET / ADMIN_AUTH_SECRET must be set in production.");
  }
  return "admin::dev-fallback-ludo-royal-secret";
}

function b64uEncode(str) {
  return Buffer.from(str).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function b64uDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  return Buffer.from(padded, "base64").toString("utf8");
}

function sign(encoded) {
  return crypto
    .createHmac("sha256", getAdminSecret())
    .update(encoded)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function createAdminSessionToken(adminDoc) {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    adminId: String(adminDoc._id || adminDoc.id),
    username: adminDoc.username,
    email: adminDoc.email,
    roleKey: adminDoc.roleKey,
    iat: nowSec,
    exp: nowSec + ADMIN_SESSION_TTL_SECONDS,
  };
  const encoded = b64uEncode(JSON.stringify(payload));
  return `${encoded}.${sign(encoded)}`;
}

export function verifyAdminSessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(b64uDecode(encoded));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed || !parsed.adminId || !parsed.roleKey || parsed.exp < nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}
