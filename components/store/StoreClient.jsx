"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, ExternalLink, QrCode, ShieldCheck, ShoppingBag, Sparkles, XCircle } from "lucide-react";
import {
  checkPaymentOrderStatusAction,
  createStoreUpiOrderAction,
  equipCosmeticAction,
  unequipCosmeticAction,
  verifySandboxUpiPaymentAction,
} from "@/actions/store";
import { soundManager } from "@/lib/sound";

const CATEGORIES = [
  { id: "all", label: "All Items" },
  { id: "token_skin", label: "Token Skins" },
  { id: "dice_skin", label: "Dice Skins" },
  { id: "board_theme", label: "Board Themes" },
  { id: "profile_frame", label: "Frames" },
  { id: "avatar", label: "Avatars" },
  { id: "animation", label: "Animations" },
  { id: "subscription", label: "VIP Pass" },
];

export default function StoreClient({ products, inventory, user }) {
  const router = useRouter();
  const [cat, setCat] = useState("all");
  const [activeOrder, setActiveOrder] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const ownedMap = new Map(inventory.map((i) => [i.productId, i]));
  const filtered = cat === "all" ? products : products.filter((p) => p.category === cat);

  async function handleBuy(productId) {
    soundManager.play("click");
    setBusyId(productId);
    setMsg({ type: "", text: "" });
    const res = await createStoreUpiOrderAction(productId);
    setBusyId(null);
    if (res.ok && res.order) {
      setActiveOrder(res.order);
    } else {
      setMsg({ type: "err", text: res.error || "Could not create UPI order." });
    }
  }

  async function handlePollStatus() {
    if (!activeOrder) return;
    const res = await checkPaymentOrderStatusAction(activeOrder.orderId);
    if (res.ok && res.order) {
      setActiveOrder(res.order);
      if (res.order.status === "verified") {
        soundManager.play("win");
        router.refresh();
      }
    }
  }

  async function handleSandboxVerify(outcome) {
    if (!activeOrder) return;
    setBusyId("verify");
    const res = await verifySandboxUpiPaymentAction(activeOrder.orderId, outcome);
    setBusyId(null);
    if (res.ok && res.order) {
      setActiveOrder(res.order);
      if (res.order.status === "verified") {
        soundManager.play("win");
        setMsg({ type: "ok", text: `Payment verified! ${res.order.productName} unlocked.` });
      } else {
        setMsg({ type: "err", text: "Order marked as failed." });
      }
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Verification error." });
    }
  }

  async function handleEquip(productId) {
    soundManager.play("click");
    setBusyId(productId);
    const res = await equipCosmeticAction(productId);
    setBusyId(null);
    if (res.ok) {
      setMsg({ type: "ok", text: "Cosmetic item equipped!" });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error });
    }
  }

  async function handleUnequip(category) {
    soundManager.play("click");
    const res = await unequipCosmeticAction(category);
    if (res.ok) {
      setMsg({ type: "ok", text: "Item unequipped." });
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      {/* Fairness & Isolation Guarantee */}
      <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-4 flex items-start gap-3 text-xs text-purple-100">
        <ShieldCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
        <div>
          <p className="font-extrabold text-white">100% Fair Cosmetic Store (UPI Payment Wallet Only)</p>
          <p>
            All store items are purely cosmetic skins, themes, frames, and VIP flair. Purchases are
            verified server-side via UPI gateway webhooks, NEVER affect dice randomness, and NEVER
            fund the Game Wallet.
          </p>
        </div>
      </div>

      {msg.text && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            msg.type === "ok"
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
              : "bg-red-500/15 border-red-400/40 text-red-200"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition ${
              cat === c.id
                ? "bg-gold-400 text-royal-950 border-gold-300"
                : "bg-royal-900 text-slate-300 border-white/10 hover:bg-royal-800"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Store Product Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => {
          const owned = ownedMap.get(item.productId);
          const isVipActive = item.category === "subscription" && user.isVip;

          return (
            <div
              key={item.productId}
              className="rounded-3xl bg-royal-900 border border-white/10 p-5 flex flex-col justify-between gap-4 shadow-royal"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="w-12 h-12 rounded-2xl bg-royal-800 border border-gold-400/30 flex items-center justify-center text-2xl">
                    {item.previewData?.badge || "✨"}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-full bg-royal-950 text-gold-300 border border-white/10">
                    {item.category.replace("_", " ")}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-black text-white">{item.name}</h3>
                  <p className="text-xs text-slate-400 mt-1">{item.description}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="text-lg font-black text-white">₹{item.priceInr}</span>

                {owned ? (
                  owned.equipped ? (
                    <button
                      type="button"
                      onClick={() => handleUnequip(item.category)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Equipped (Unequip)
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === item.productId}
                      onClick={() => handleEquip(item.productId)}
                      className="px-4 py-2 rounded-xl bg-indigo-500 text-white text-xs font-extrabold"
                    >
                      Equip
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={busyId === item.productId}
                    onClick={() => handleBuy(item.productId)}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs flex items-center gap-1.5 active:scale-95 transition"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    {busyId === item.productId
                      ? "Creating Order..."
                      : isVipActive
                        ? "Extend VIP (UPI)"
                        : "Buy via UPI"}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* My Inventory Summary */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
        <h2 className="text-base font-black text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-gold-400" />
          My Inventory ({inventory.length} owned)
        </h2>
        {inventory.length === 0 ? (
          <p className="text-xs text-slate-400">You have not unlocked any store cosmetics yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {inventory.map((inv) => (
              <div
                key={inv.productId}
                className={`px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  inv.equipped
                    ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                    : "bg-royal-800 border-white/10 text-slate-200"
                }`}
              >
                <span>{inv.previewData?.badge || "✨"}</span>
                <span>{inv.productName}</span>
                {inv.equipped && <span className="text-[10px] uppercase text-emerald-300">Active</span>}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* UPI Checkout & Server Verification Modal */}
      {activeOrder && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-gold-400/50 p-6 space-y-4 shadow-royal">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <QrCode className="w-5 h-5 text-gold-400" />
                UPI Checkout
              </h3>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="rounded-2xl bg-royal-950 border border-white/10 p-4 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-400">Order ID</span>
                <span className="font-mono font-bold text-gold-300">{activeOrder.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Item</span>
                <span className="font-bold text-white">{activeOrder.productName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Amount</span>
                <span className="font-black text-emerald-300">₹{activeOrder.amountInr} INR</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Gateway</span>
                <span className="uppercase font-bold text-sky-300">{activeOrder.provider}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Server Status</span>
                <span className="uppercase font-black text-gold-300">{activeOrder.status}</span>
              </div>
            </div>

            {activeOrder.status === "pending" && (
              <>
                {activeOrder.qrSvgDataUrl && (
                  <div className="bg-white rounded-2xl p-4 w-48 h-48 mx-auto flex items-center justify-center">
                    <img
                      src={activeOrder.qrSvgDataUrl}
                      alt="UPI Dynamic QR Code"
                      className="w-full h-full"
                    />
                  </div>
                )}

                <a
                  href={activeOrder.upiUri}
                  className="w-full py-2.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in UPI App (GPay / PhonePe / Paytm)
                </a>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={handlePollStatus}
                    className="w-full py-2.5 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/15 text-xs font-bold text-white"
                  >
                    Refresh Server Verification Status
                  </button>

                  {activeOrder.provider === "upi_sandbox" && (
                    <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3 space-y-2">
                      <p className="text-[11px] text-amber-200 font-semibold text-center">
                        UPI Sandbox Mode — Dispatch Signed Server Webhook Test:
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busyId === "verify"}
                          onClick={() => handleSandboxVerify("verified")}
                          className="py-2 rounded-xl bg-emerald-500 text-royal-950 font-black text-xs"
                        >
                          Verify Payment ✓
                        </button>
                        <button
                          type="button"
                          disabled={busyId === "verify"}
                          onClick={() => handleSandboxVerify("failed")}
                          className="py-2 rounded-xl bg-red-500/20 text-red-300 font-bold text-xs"
                        >
                          Simulate Fail ✕
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {activeOrder.status === "verified" && (
              <div className="text-center space-y-2 py-3">
                <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
                <p className="text-base font-black text-emerald-300">Payment Verified by Server!</p>
                <p className="text-xs text-slate-300">
                  Your cosmetic item is now unlocked in your Inventory.
                </p>
              </div>
            )}

            {activeOrder.status === "failed" && (
              <div className="text-center space-y-2 py-3">
                <XCircle className="w-12 h-12 text-red-400 mx-auto" />
                <p className="text-base font-black text-red-300">Payment Failed</p>
                <p className="text-xs text-slate-400">No items were unlocked. You can retry anytime.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
