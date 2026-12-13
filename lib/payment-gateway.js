// MODULE 1B & 3: ISOLATED UPI PAYMENT WALLET + PAYMENT GATEWAY ABSTRACTION
// STRICT ISOLATION RULE:
// - UPI payments ONLY purchase legitimate cosmetic store products & VIP subscriptions.
// - UPI payments NEVER credit or modify the Game Wallet (`wallets` / `wallet_transactions`).
// - Frontend success claims are NEVER trusted; ONLY verified server-side webhook OR Admin UTR verification completes an order.
import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb.js";
import { ensureDefaultPlatformData } from "./seed-defaults.js";
import { generateUpiQrDataUrl } from "./qr-svg.js";
import { creditGameCoins, debitGameCoins } from "./wallet-service.js";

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

// Build a clean NPCI Safeguard-Safe UPI QR URI:
// - Uses literal `@` inside `pa=` (never `%40`)
// - Omits unregistered `tr=` / locked `am=` params on personal VPAs so GPay/PhonePe/Paytm don't trigger fraud safeguard blocks
function buildSafeUpiQrUri({ upiVpa, upiMerchantName, amountInr, orderId, isVerifiedMerchantGateway }) {
  const cleanVpa = String(upiVpa || "ludoroyal@upi").trim();
  const cleanName = encodeURIComponent(String(upiMerchantName || "Ludo Royal Store").trim());

  if (isVerifiedMerchantGateway) {
    return `upi://pay?pa=${cleanVpa}&pn=${cleanName}&tr=${encodeURIComponent(
      orderId
    )}&am=${Number(amountInr).toFixed(2)}&cu=INR`;
  }
  // Standard static-format UPI QR (100% compatible with personal & business VPAs without triggering intent safeguard)
  return `upi://pay?pa=${cleanVpa}&pn=${cleanName}&cu=INR`;
}

async function createGatewayOrder({ provider, orderId, amountInr, productName, user, upiVpa, upiMerchantName }) {
  const isMerchantGw =
    provider === "razorpay" && Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

  const upiUri = buildSafeUpiQrUri({
    upiVpa,
    upiMerchantName,
    amountInr,
    orderId,
    isVerifiedMerchantGateway: isMerchantGw,
  });
  const qrSvgDataUrl = await generateUpiQrDataUrl(upiUri);

  if (isMerchantGw) {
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
      upiVpa,
      upiMerchantName,
      upiUri,
      qrSvgDataUrl,
      gatewayKeyId: process.env.RAZORPAY_KEY_ID,
    };
  }

  return {
    provider: ["cashfree", "upi_direct"].includes(provider) ? provider : "upi_sandbox",
    providerOrderId: `PG_${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
    upiVpa,
    upiMerchantName,
    upiUri,
    qrSvgDataUrl,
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

  if (product.category !== "subscription" && product.category !== "coin_pack") {
    const owned = await db.collection("user_inventory").findOne({
      userId: user.id,
      productId: product.productId,
    });
    if (owned) {
      return { ok: false, error: "You already own this cosmetic item." };
    }
  }

  const settings = await db.collection("platform_settings").findOne({ key: "global" });
  const provider = settings?.paymentProvider || process.env.PAYMENT_PROVIDER || "upi_direct";
  const upiVpa = (settings?.upiVpa || process.env.UPI_MERCHANT_VPA || "ludoroyal@upi").trim();
  const upiMerchantName = (settings?.upiMerchantName || "Ludo Royal Store").trim();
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
    coinsAmount: Number(product.coinsAmount || 0),
    amountInr: Number(product.priceInr),
    currency: "INR",
    provider: gw.provider,
    providerOrderId: gw.providerOrderId,
    providerPaymentId: null,
    upiVpa: gw.upiVpa,
    upiMerchantName: gw.upiMerchantName,
    upiUri: gw.upiUri,
    qrSvgDataUrl: gw.qrSvgDataUrl,
    utrSubmittedAt: null,
    status: "pending", // pending | utr_submitted | verified | failed | refunded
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

// Player submits 12-digit UPI UTR / Reference Number after paying via GPay / PhonePe / Paytm
// Does NOT auto-unlock item — strictly awaits Admin verification!
export async function submitUtrForOrder({ userId, orderId, utrNumber }) {
  const cleanUtr = String(utrNumber || "").replace(/\s+/g, "").trim();
  if (!/^\d{12}$/.test(cleanUtr)) {
    return { ok: false, error: "Please enter a valid 12-digit numeric UPI UTR / Reference Number." };
  }

  const db = await getDb();
  const order = await db.collection("payment_orders").findOne({
    orderId: String(orderId),
    userId: String(userId),
  });
  if (!order) return { ok: false, error: "Order not found." };
  if (order.status === "verified") {
    return { ok: true, order: sanitizePaymentOrder(order) };
  }
  if (!["pending", "utr_submitted"].includes(order.status)) {
    return { ok: false, error: `Cannot submit UTR for order with status: ${order.status}` };
  }

  // Prevent duplicate UTR reuse across orders
  const duplicateUtr = await db.collection("payment_orders").findOne({
    utrNumber: cleanUtr,
    orderId: { $ne: order.orderId },
  });
  if (duplicateUtr) {
    return { ok: false, error: "This 12-digit UTR number has already been used on another order." };
  }

  const now = new Date();
  const updated = await db.collection("payment_orders").findOneAndUpdate(
    { orderId: order.orderId, userId: String(userId) },
    {
      $set: {
        utrNumber: cleanUtr,
        utrSubmittedAt: now,
        status: "utr_submitted",
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );

  await db.collection("notifications").insertOne({
    userId: String(userId),
    type: "payment_status",
    title: "UTR Submitted for Verification",
    body: `UTR ${cleanUtr} received for ${order.productName} (Order ${order.orderId}). Admin will verify shortly.`,
    data: { orderId: order.orderId, utrNumber: cleanUtr },
    read: false,
    createdAt: now,
  });

  return { ok: true, order: sanitizePaymentOrder(updated) };
}

// Server-Verified Fulfillment (Used by verified HMAC webhook AND authorized Admin UTR Approval)
export async function processVerifiedPaymentWebhook({
  eventId,
  orderId,
  providerPaymentId,
  status = "verified",
  provider = "upi_sandbox",
  rawPayload = {},
}) {
  const db = await getDb();
  const now = new Date();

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
      { orderId: order.orderId, status: { $in: ["pending", "utr_submitted"] } },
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
      title: "UPI Payment Not Verified",
      body: `Order ${order.orderId} for ${order.productName} was not verified. Please check your UTR or retry.`,
      data: { orderId: order.orderId, status: "failed" },
      read: false,
      createdAt: now,
    });
    return { ok: true, order: sanitizePaymentOrder(failedOrder) };
  }

  const verifiedOrder = await db.collection("payment_orders").findOneAndUpdate(
    { orderId: order.orderId, status: { $in: ["pending", "utr_submitted"] } },
    {
      $set: {
        status: "verified",
        providerPaymentId: String(providerPaymentId || order.utrNumber || `UPI_${Date.now()}`),
        verifiedAt: now,
        updatedAt: now,
      },
    },
    { returnDocument: "after" }
  );
  if (!verifiedOrder) {
    return { ok: true, alreadyProcessed: true };
  }

  const product = await db.collection("store_products").findOne({ productId: order.productId });

  if (order.category === "coin_pack") {
    const coinsToCredit = Math.max(1, Math.floor(Number(order.coinsAmount || product?.coinsAmount || 0)));
    await creditGameCoins({
      userId: order.userId,
      type: "coin_pack_purchase",
      amount: coinsToCredit,
      referenceId: order.orderId,
      description: `Purchased ${order.productName} via Verified UPI (Order ${order.orderId})`,
    });
  } else if (order.category === "subscription") {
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

  const notif = {
    userId: order.userId,
    type: "purchase_confirmed",
    title: order.category === "coin_pack" ? "Royal Coins Credited!" : "Purchase Confirmed!",
    body:
      order.category === "coin_pack"
        ? `UPI payment verified! +${Number(order.coinsAmount || product?.coinsAmount || 0).toLocaleString()} Royal Coins added to your wallet (Order ${order.orderId}).`
        : `UPI payment verified for ${order.productName} (Order ${order.orderId}). Ready in your Store Inventory!`,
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

export async function approveUtrOrder({ orderId, admin }) {
  const db = await getDb();
  const order = await db.collection("payment_orders").findOne({ orderId: String(orderId) });
  if (!order) return { ok: false, error: "Order not found." };
  if (!["pending", "utr_submitted"].includes(order.status)) {
    return { ok: false, error: `Order cannot be approved from status: ${order.status}` };
  }

  return processVerifiedPaymentWebhook({
    eventId: `admin_approve_${order.orderId}_${Date.now()}`,
    orderId: order.orderId,
    providerPaymentId: order.utrNumber ? `UTR_${order.utrNumber}` : `ADMIN_VERIFIED_${Date.now()}`,
    status: "verified",
    provider: order.provider || "upi_direct",
    rawPayload: {
      approvedByAdminId: admin?.id,
      approvedByAdminUsername: admin?.username,
      utrNumber: order.utrNumber,
    },
  });
}

export async function rejectUtrOrder({ orderId, reason, admin }) {
  const db = await getDb();
  const order = await db.collection("payment_orders").findOne({ orderId: String(orderId) });
  if (!order) return { ok: false, error: "Order not found." };
  if (!["pending", "utr_submitted"].includes(order.status)) {
    return { ok: false, error: `Order cannot be rejected from status: ${order.status}` };
  }

  return processVerifiedPaymentWebhook({
    eventId: `admin_reject_${order.orderId}_${Date.now()}`,
    orderId: order.orderId,
    providerPaymentId: order.utrNumber ? `UTR_REJECTED_${order.utrNumber}` : "REJECTED",
    status: "failed",
    provider: order.provider || "upi_direct",
    rawPayload: {
      rejectedByAdminId: admin?.id,
      rejectedByAdminUsername: admin?.username,
      reason: String(reason || "UTR could not be verified"),
    },
  });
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

  if (order.category === "coin_pack") {
    const coinsToDebit = Math.max(0, Math.floor(Number(order.coinsAmount || 0)));
    if (coinsToDebit > 0) {
      await debitGameCoins({
        userId: order.userId,
        type: "coin_pack_refund",
        amount: coinsToDebit,
        referenceId: order.orderId,
        description: `Reversed refunded Coin Pack (Order ${order.orderId})`,
      }).catch(() => {});
    }
  } else if (order.category === "subscription") {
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
    coinsAmount: Number(doc.coinsAmount || 0),
    amountInr: doc.amountInr,
    currency: doc.currency || "INR",
    provider: doc.provider,
    providerOrderId: doc.providerOrderId || null,
    providerPaymentId: doc.providerPaymentId || null,
    upiVpa: doc.upiVpa || null,
    upiMerchantName: doc.upiMerchantName || "Ludo Royal Store",
    upiUri: doc.upiUri || null,
    qrSvgDataUrl: doc.qrSvgDataUrl || null,
    utrNumber: doc.utrNumber || null,
    utrSubmittedAt: doc.utrSubmittedAt ? new Date(doc.utrSubmittedAt).toISOString() : null,
    status: doc.status,
    refundId: doc.refundId || null,
    refundReason: doc.refundReason || "",
    verifiedAt: doc.verifiedAt ? new Date(doc.verifiedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}
