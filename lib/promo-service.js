// Promo / Redeem Codes Service (JavaScript Only)
import { getDb } from "./mongodb.js";
import { creditGameCoins } from "./wallet-service.js";
import { sanitizeText } from "./validation.js";

const DEFAULT_PROMO_SEEDED = globalThis.__lrPromoSeeded || false;

export function normalizePromoCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 24);
}

export async function ensureStarterPromo() {
  if (globalThis.__lrPromoSeeded) return;
  const db = await getDb();
  const count = await db.collection("promo_codes").estimatedDocumentCount();
  if (count === 0) {
    await db
      .collection("promo_codes")
      .updateOne(
        { code: "ROYAL500" },
        {
          $setOnInsert: {
            code: "ROYAL500",
            coins: 500,
            maxUses: 1000,
            usedCount: 0,
            active: true,
            expiresAt: null,
            note: "Welcome Launch Promo Code",
            createdBy: "system",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        { upsert: true }
      )
      .catch(() => {});
  }
  globalThis.__lrPromoSeeded = true;
}

export async function redeemPromoCode({ userId, username, code }) {
  await ensureStarterPromo();
  const cleanCode = normalizePromoCode(code);
  if (cleanCode.length < 3) {
    return { ok: false, error: "Enter a valid promo code (at least 3 characters)." };
  }

  const db = await getDb();
  const promo = await db.collection("promo_codes").findOne({ code: cleanCode });
  if (!promo) {
    return { ok: false, error: "Invalid promo code." };
  }
  if (!promo.active) {
    return { ok: false, error: "This promo code is currently disabled." };
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
    return { ok: false, error: "This promo code has expired." };
  }
  if (Number(promo.usedCount || 0) >= Number(promo.maxUses || 0)) {
    return { ok: false, error: "This promo code has reached its redemption limit." };
  }

  const existing = await db.collection("promo_redemptions").findOne({
    code: cleanCode,
    userId: String(userId),
  });
  if (existing) {
    return { ok: false, error: "You have already redeemed this promo code." };
  }

  // Atomically increment usedCount only if below maxUses
  const incRes = await db.collection("promo_codes").updateOne(
    {
      _id: promo._id,
      active: true,
      usedCount: { $lt: Number(promo.maxUses || 1) },
    },
    { $inc: { usedCount: 1 }, $set: { updatedAt: new Date() } }
  );

  if (incRes.modifiedCount === 0) {
    return { ok: false, error: "Promo code limit reached. Try another code!" };
  }

  const coins = Math.max(1, Number(promo.coins || 0));
  const now = new Date();
  await db.collection("promo_redemptions").insertOne({
    code: cleanCode,
    userId: String(userId),
    username: sanitizeText(username || "Player", 24),
    coins,
    redeemedAt: now,
  });

  const wallet = await creditGameCoins({
    userId: String(userId),
    type: "promo_code",
    amount: coins,
    referenceId: cleanCode,
    description: `Promo Code Redeemed (${cleanCode})`,
  });

  return {
    ok: true,
    code: cleanCode,
    coins,
    newBalance: wallet?.balance ?? null,
    message: `🎉 Redeemed ${cleanCode}! +${coins} Royal Coins added!`,
  };
}

export async function listAllPromoCodes() {
  await ensureStarterPromo();
  const db = await getDb();
  const docs = await db.collection("promo_codes").find({}).sort({ createdAt: -1 }).limit(100).toArray();
  return docs.map((d) => ({
    id: d._id.toString(),
    code: d.code,
    coins: Number(d.coins || 0),
    maxUses: Number(d.maxUses || 0),
    usedCount: Number(d.usedCount || 0),
    active: Boolean(d.active),
    expiresAt: d.expiresAt ? new Date(d.expiresAt).toISOString() : null,
    note: d.note || "",
    createdBy: d.createdBy || "admin",
    createdAt: d.createdAt ? new Date(d.createdAt).toISOString() : null,
  }));
}
