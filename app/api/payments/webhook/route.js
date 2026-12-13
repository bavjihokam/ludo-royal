// Verified Server-Side Payment Gateway Webhook Endpoint (Razorpay / Cashfree / UPI Sandbox)
// Never trusts unverified frontend claims — strictly validates HMAC-SHA256 signatures.
import { NextResponse } from "next/server";
import {
  processVerifiedPaymentWebhook,
  verifyWebhookSignature,
} from "@/lib/payment-gateway";

export async function POST(request) {
  try {
    const rawBody = await request.text();
    if (!rawBody) {
      return NextResponse.json({ ok: false, error: "Empty payload." }, { status: 400 });
    }

    const rzpSig = request.headers.get("x-razorpay-signature");
    const cfSig = request.headers.get("x-webhook-signature");
    const ludoSig = request.headers.get("x-ludo-webhook-signature");

    const provider = rzpSig ? "razorpay" : cfSig ? "cashfree" : "upi_sandbox";
    const providedSig = rzpSig || cfSig || ludoSig || "";

    if (!verifyWebhookSignature(rawBody, providedSig, provider)) {
      return NextResponse.json(
        { ok: false, error: "Invalid webhook HMAC signature." },
        { status: 401 }
      );
    }

    const parsed = JSON.parse(rawBody);

    // Normalize Razorpay vs Cashfree vs Sandbox webhook formats
    let eventId = parsed.eventId || parsed.id || `evt_${Date.now()}`;
    let orderId = parsed.orderId;
    let providerPaymentId = parsed.providerPaymentId || "";
    let status = parsed.status === "failed" ? "failed" : "verified";

    if (provider === "razorpay" && parsed.payload?.payment?.entity) {
      const entity = parsed.payload.payment.entity;
      eventId = request.headers.get("x-razorpay-event-id") || entity.id;
      orderId = entity.notes?.orderId || parsed.payload?.order?.entity?.receipt || entity.order_id;
      providerPaymentId = entity.id;
      status = parsed.event === "payment.failed" ? "failed" : "verified";
    }

    if (!orderId) {
      return NextResponse.json({ ok: false, error: "Missing orderId." }, { status: 400 });
    }

    const result = await processVerifiedPaymentWebhook({
      eventId,
      orderId,
      providerPaymentId,
      status,
      provider,
      rawPayload: parsed,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    console.error("[Webhook Error]", err.message);
    return NextResponse.json({ ok: false, error: "Webhook processing failed." }, { status: 500 });
  }
}
