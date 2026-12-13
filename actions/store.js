"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/mongodb";
import { requireUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createUpiStoreOrder,
  processVerifiedPaymentWebhook,
  sanitizePaymentOrder,
  signWebhookPayload,
  submitUtrForOrder,
  verifyWebhookSignature,
} from "@/lib/payment-gateway";

const CATEGORY_TO_EQUIP_FIELD = {
  token_skin: "tokenSkin",
  dice_skin: "diceSkin",
  board_theme: "boardTheme",
  profile_frame: "profileFrame",
  animation: "animation",
};

export async function createStoreUpiOrderAction(productId) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`upi_order:${user.id}`, 10, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many order attempts. Please wait a minute." };

    const res = await createUpiStoreOrder({ user, productId });
    if (res.ok) {
      revalidatePath("/payments");
      revalidatePath("/store");
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err.message === "AUTH_REQUIRED" ? "Please sign in to purchase items." : err.message,
    };
  }
}

// Server-side order status poll (never trusts frontend status!)
export async function checkPaymentOrderStatusAction(orderId) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const doc = await db.collection("payment_orders").findOne({
      orderId: String(orderId),
      userId: user.id,
    });
    if (!doc) return { ok: false, error: "Order not found." };
    return { ok: true, order: sanitizePaymentOrder(doc) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function submitOrderUtrAction(orderId, utrNumber) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`utr_submit:${user.id}`, 12, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many UTR attempts. Please wait a minute." };

    const res = await submitUtrForOrder({ userId: user.id, orderId, utrNumber });
    if (res.ok) {
      revalidatePath("/payments");
      revalidatePath("/store");
      revalidatePath("/admin/payments");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

// ONLY for `upi_sandbox` test provider: simulates the payment gateway sending a signed HMAC webhook
// to our server verification pipeline. Blocked when provider is live Razorpay/Cashfree!
export async function verifySandboxUpiPaymentAction(orderId, outcome = "verified") {
  try {
    const user = await requireUser();
    const db = await getDb();
    const order = await db.collection("payment_orders").findOne({
      orderId: String(orderId),
      userId: user.id,
    });
    if (!order) return { ok: false, error: "Order not found." };
    if (order.provider !== "upi_sandbox") {
      return {
        ok: false,
        error: "Live gateway orders can only be verified by the payment provider's signed webhook.",
      };
    }

    const eventPayload = {
      eventId: `evt_${crypto.randomBytes(6).toString("hex")}`,
      orderId: order.orderId,
      providerPaymentId: `UPI_SBX_${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
      status: outcome === "failed" ? "failed" : "verified",
      provider: "upi_sandbox",
    };
    const rawBody = JSON.stringify(eventPayload);
    const signature = signWebhookPayload(rawBody, "upi_sandbox");

    if (!verifyWebhookSignature(rawBody, signature, "upi_sandbox")) {
      return { ok: false, error: "Webhook signature verification failed." };
    }

    const res = await processVerifiedPaymentWebhook({
      ...eventPayload,
      rawPayload: eventPayload,
    });

    revalidatePath("/store");
    revalidatePath("/payments");
    revalidatePath("/profile");
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function equipCosmeticAction(productId) {
  try {
    const user = await requireUser();
    const db = await getDb();
    const owned = await db.collection("user_inventory").findOne({
      userId: user.id,
      productId: String(productId),
      revoked: { $ne: true },
    });
    if (!owned) return { ok: false, error: "You do not own this item." };

    const field = CATEGORY_TO_EQUIP_FIELD[owned.category];
    if (!field) {
      return { ok: false, error: "This item is automatically active or selected on your Profile." };
    }

    await db.collection("user_inventory").updateMany(
      { userId: user.id, category: owned.category },
      { $set: { equipped: false } }
    );
    await db.collection("user_inventory").updateOne(
      { _id: owned._id },
      { $set: { equipped: true, updatedAt: new Date() } }
    );
    await db.collection("users").updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { [`equipped.${field}`]: owned.productId, updatedAt: new Date() } }
    );

    revalidatePath("/store");
    revalidatePath("/profile");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function unequipCosmeticAction(category) {
  try {
    const user = await requireUser();
    const field = CATEGORY_TO_EQUIP_FIELD[category];
    if (!field) return { ok: false, error: "Invalid cosmetic category." };

    const db = await getDb();
    await db.collection("user_inventory").updateMany(
      { userId: user.id, category },
      { $set: { equipped: false } }
    );
    await db.collection("users").updateOne(
      { _id: new ObjectId(user.id) },
      { $set: { [`equipped.${field}`]: null, updatedAt: new Date() } }
    );

    revalidatePath("/store");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
