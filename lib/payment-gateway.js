// MODULE 1B & 3: ISOLATED UPI PAYMENT WALLET + PAYMENT GATEWAY ABSTRACTION
// STRICT ISOLATION RULE:
// - UPI payments ONLY purchase legitimate cosmetic store products & VIP subscriptions.
// - UPI payments NEVER credit or modify the Game Wallet (`wallets` / `wallet_transactions`).
// - Frontend success claims are NEVER trusted; ONLY server-verified HMAC webhook / gateway checks complete an order.
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { ensureDefaultPlatformData } from "./seed-defaults.js";
import { generateUpiQrSvgDataUrl } from "./qr-svg.js";

function getWebhookSecret(provider) {
  if (provider === "razorpay" && process.env.RAZORPAY_WEBHOOK_SECRET) {
    return process.env.RAZORPAY_WEBHOOK_SECRET;
  }
  if (provider === "cashfree" && process.env.CASHFREE_WEBHOOK_SECRET) {
    return process.env.CASHFREE_WEBHOOK_SECRET;
  }
  return process.env.PAYMENT_WEBHOOK_SECRET || process.env.AUTH_SECRET || "ludo-royal-upi-webhook-secret";
}

export function generateOrderId() {
  return `LRORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export function signWebhookPayload(rawBody, provider = "upi_sandbox") {
  return crypto
    .createHmac("sha256", getWebhookSecret(provider))
    .update(rawBody)
    .digest("hex");
}

export function verifyWebhookSignature(rawBody, providedSignature, provider = "upi_sandbox") {
  if (!providedSignature || typeof providedSignature !== "string") return false;
  const expected = signWebhookPayload(rawBody, provider);
  const a = Buffer.from(providedSignature.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Pluggable Gateway Adapters (Razorpay UPI / Cashfree UPI / UPI Sandbox)
async function createGatewayOrder({ provider, orderId, amountInr, productName, user, upiVpa, upiMerchantName }) {
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiVpa)}&pn=${encodeURIComponent(
    upiMerchantName
  )}&tr=${encodeURIComponent(orderId)}&tn=${encodeURIComponent(
    `Ludo Royal: ${productName}`
  )}&am=${Number(amountInr).toFixed(2)}&cu=INR`;

  if (provider === "razorpay" && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    const auth = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: Math.round(Number(amountInr) * 100),
        currency: "INR",
        receipt: orderId,
        notes: {
          userId: user.id,
          productName,
          walletIsolation: "PAYMENT_WALLET_ONLY",
        },
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Razorpay order creation failed: ${text.slice(0, 140)}`);
    }
    const data = await res.json();
    return {
      provider: "razorpay",
      providerOrderId: data.id,
      upiUri,
      qrSvgDataUrl: generateUpiQrSvgDataUrl(upiUri),
      gatewayKeyId: process.env.RAZORPAY_KEY_ID,
    };
  }

  // Cashfree or built-in UPI Sandbox Gateway (real server-verified HMAC webhook flow)
  return {
    provider: provider === "cashfree" ? "cashfree" : "upi_sandbox",
    providerOrderId: `PG_${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
    upiUri,
    qrSvgDataUrl: generateUpiQrSvgDataUrl(upiUri),
    gatewayKeyId: null,
  };
}

export async function createUpiStoreOrder({ user, productId }) {
  await ensureDefaultPlatformData();
  const db = await getDb();

  const product = await db.collection("store_products").findOne({
    productId: String(productId),
    active: true,
  });
  if (!product) {
    return { ok: false, error: "Store product not found or unavailable." };
  }

  // Prevent duplicate ownership for one-time cosmetics (VIP subscriptions can be renewed)
  if (product.category !== "subscription") {
    const owned = await db.collection("user_inventory").findOne({
      userId: user.id,
      productId: product.productId,
    });
    if (owned) {
      return { ok: false, error: "You already own this cosmetic item." };
    }
  }

  const settings = await db.collection("platform_settings").findOne({ key: "global" });
  const provider = settings?.paymentProvider || process.env.PAYMENT_PROVIDER || "upi_sandbox";
  const upiVpa = settings?.upiVpa || process.env.UPI_MERCHANT_VPA || "ludoroyal@upi";
  const upiMerchantName = settings?.upiMerchantName || "Ludo Royal Store";
  const orderId = generateOrderId();

  const gw = await createGatewayOrder({
    provider,
    orderId,
    amountInr: product.priceInr,
    productName: product.name,
    user,
    upiVpa,
    upiMerchantName,
  });

  const now = new Date();
  const orderDoc = {
    orderId,
    userId: user.id,
    username: user.username,
    playerId: user.playerId,
    productId: product.productId,
    productName: product.name,
    category: product.category,
    amountInr: Number(product.priceInr),
    currency: "INR",
    provider: gw.provider,
    providerOrderId: gw.providerOrderId,
    providerPaymentId: null,
    upiUri: gw.upiUri,
    qrSvgDataUrl: gw.qrSvgDataUrl,
    status: "pending", // pending | verified | failed | refunded
    refundId: null,
    refundReason: "",
    verifiedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection("payment_orders").insertOne(orderDoc);

  return {
    ok: true,
    order: sanitizePaymentOrder(orderDoc),
  };
}

// Server-Verified Webhook Completion (Idempotent + Duplicate-Safe + NEVER touches Game Wallet)
export async function processVerifiedPaymentWebhook({
  eventId,
  orderId,
  providerPaymentId,
  status = "verified", // verified | failed
  provider = "upi_sandbox",
  rawPayload = {},
}) {
  const db = await getDb();
  const now = new Date();

  // 1. Idempotency guard against duplicate webhooks
  try {
    await db.collection("payment_webhooks").insertOne({
      eventId: String(eventId),
      orderId: String(orderId),
      providerPaymentId: String(providerPaymentId || ""),
      provider: String(provider),
      status,
      rawPayload,
      receivedAt: now,
    });
  } catch (err) {
    if (err.code === 11000) {
      return { ok: true, duplicate: true };
    }
    throw err;
  }

  const order = await db.collection("payment_orders").findOne({ orderId: String(orderId) });
  if (!order) return { ok: false, error: "Order not found." };

  if (order.status === "verified" || order.status === "refunded") {
    return { ok: true, alreadyProcessed: true, order: sanitizePaymentOrder(order) };
  }

  if (status === "failed") {
    const failedOrder = await db.collection("payment_orders").findOneAndUpdate(
      { orderId: order.orderId, status: "pending" },
      {
        $set: {
          status: "failed",
          providerPaymentId: providerPaymentId || null,
          updatedAt: now,
        },
      },
      { returnDocument: "after" }
    );
    await db.collection("notifications").insertOne({
      userId: order.userId,
      type: "payment_status",
      title: "UPI Payment Failed",
      body: `Order ${order.orderId} for ${order.productName} failed. No items were charged.`,
      data: { orderId: order.orderId, status: "failed" },
      read: false,
      createdAt: now,
    });
    return { ok: true, order: sanitizePaymentOrder(failedOrder) };
  }

  // 2. Atomically transition pending -> verified (prevents race/double fulfillment)
  const verifiedOrder = await db.collection("payment_orders").findOneAndUpdate(
    { orderId: order.orderId, status: "pending" },
    {
      $set: {
        status: "verified",
        providerPaymentId: String(providerPaymentId || `UPI_${Date.now()}`),
        verifiedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );
  if (!verifiedOrder) {
    return { ok: true, alreadyProcessed: true };
  }

  // 3. Fulfill digital product (Inventory or VIP Subscription — NEVER Game Wallet!)
  const product = await db.collection("store_products").findOne({ productId: order.productId });

  if (order.category === "subscription") {
    const days = product?.durationDays || 30;
    const userDoc = ObjectId.isValid(order.userId)
      ? await db.collection("users").findOne({ _id: new ObjectId(order.userId) })
      : null;
    const baseTime =
      userDoc?.vipUntil && new Date(userDoc.vipUntil) > now
        ? new Date(userDoc.vipUntil).getTime()
        : now.getTime();
    const expiresAt = new Date(baseTime + days * 24 * 60 * 60 * 1000);

    await db.collection("subscriptions").updateOne(
      { orderId: order.orderId },
      {
        $set: {
          userId: order.userId,
          planId: order.productId,
          planName: order.productName,
          orderId: order.orderId,
          status: "active",
          startsAt: now,
          expiresAt,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    if (ObjectId.isValid(order.userId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(order.userId) },
        { $set: { vipUntil: expiresAt, updatedAt: now } }
      );
    }
  } else {
    await db.collection("user_inventory").updateOne(
      { userId: order.userId, productId: order.productId },
      {
        $set: {
          userId: order.userId,
          productId: order.productId,
          productName: order.productName,
          category: order.category,
          orderId: order.orderId,
          previewData: product?.previewData || {},
          revoked: false,
          updatedAt: now,
        },
        $setOnInsert: { equipped: false, acquiredAt: now },
      },
      { upsert: true }
    );
  }

  // 4. Send Purchase Confirmation Notification
  const notif = {
    userId: order.userId,
    type: "purchase_confirmed",
    title: "Purchase Confirmed!",
    body: `UPI payment verified for ${order.productName} (Order ${order.orderId}). Ready in your Store Inventory!`,
    data: { orderId: order.orderId, productId: order.productId },
    read: false,
    createdAt: now,
  };
  await db.collection("notifications").insertOne(notif);
  if (global._ludoRoyalIO) {
    global._ludoRoyalIO.to(`user:${order.userId}`).emit("notification:new", {
      ...notif,
      createdAt: now.toISOString(),
    });
  }

  return { ok: true, order: sanitizePaymentOrder(verifiedOrder) };
}

export async function refundVerifiedOrder({ orderId, reason, admin }) {
  const db = await getDb();
  const order = await db.collection("payment_orders").findOne({ orderId: String(orderId) });
  if (!order) return { ok: false, error: "Payment order not found." };
  if (order.status !== "verified") {
    return { ok: false, error: `Only verified orders can be refunded (current: ${order.status}).` };
  }

  const now = new Date();
  const refundId = `RFND-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

  // If live Razorpay payment, trigger Razorpay refund API when credentials exist
  if (
    order.provider === "razorpay" &&
    order.providerPaymentId &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  ) {
    const auth = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");
    const r = await fetch(`https://api.razorpay.com/v1/payments/${order.providerPaymentId}/refund`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({ notes: { reason, admin: admin?.username || "admin" } }),
    });
    if (!r.ok) {
      const txt = await r.text();
      return { ok: false, error: `Gateway refund error: ${txt.slice(0, 120)}` };
    }
  }

  await db.collection("payment_orders").updateOne(
    { orderId: order.orderId },
    {
      $set: {
        status: "refunded",
        refundId,
        refundReason: String(reason || "Admin refund"),
        refundedAt: now,
        updatedAt: now,
      },
    }
  );

  // Revoke item / subscription cleanly
  if (order.category === "subscription") {
    await db.collection("subscriptions").updateOne(
      { orderId: order.orderId },
      { $set: { status: "refunded", updatedAt: now } }
    );
    if (ObjectId.isValid(order.userId)) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(order.userId) },
        { $set: { vipUntil: null, updatedAt: now } }
      );
    }
  } else {
    await db.collection("user_inventory").deleteOne({
      userId: order.userId,
      productId: order.productId,
    });
  }

  await db.collection("notifications").insertOne({
    userId: order.userId,
    type: "payment_status",
    title: "Payment Refunded",
    body: `Order ${order.orderId} (₹${order.amountInr}) was refunded. Ref: ${refundId}.`,
    data: { orderId: order.orderId, refundId },
    read: false,
    createdAt: now,
  });

  return { ok: true, refundId };
}

export function sanitizePaymentOrder(doc) {
  if (!doc) return null;
  return {
    orderId: doc.orderId,
    userId: doc.userId,
    username: doc.username || "",
    playerId: doc.playerId || "",
    productId: doc.productId,
    productName: doc.productName,
    category: doc.category,
    amountInr: doc.amountInr,
    currency: doc.currency || "INR",
    provider: doc.provider,
    providerOrderId: doc.providerOrderId || null,
    providerPaymentId: doc.providerPaymentId || null,
    upiUri: doc.upiUri || null,
    qrSvgDataUrl: doc.qrSvgDataUrl || null,
    status: doc.status,
    refundId: doc.refundId || null,
    refundReason: doc.refundReason || "",
    verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}
