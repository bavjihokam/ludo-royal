"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  buyStoreItemWithCoinsAction,
  checkPaymentOrderStatusAction,
  createStoreUpiOrderAction,
  equipCosmeticAction,
  submitOrderUtrAction,
  unequipCosmeticAction,
  verifySandboxUpiPaymentAction,
} from "@/actions/store";
import { soundManager } from "@/lib/sound";

const CATEGORIES = [
  { id: "all", label: "All Items" },
  { id: "coin_pack", label: "🪙 Buy Coins" },
  { id: "token_skin", label: "Token Skins" },
  { id: "dice_skin", label: "Dice Skins" },
  { id: "board_theme", label: "Board Themes" },
  { id: "profile_frame", label: "Frames" },
  { id: "avatar", label: "Avatars" },
  { id: "animation", label: "Animations" },
  { id: "subscription", label: "VIP Pass" },
];

export default function StoreClient({
  products,
  inventory,
  user,
  coinBalance = 0,
  initialCategory = "all",
}) {
  const router = useRouter();
  const validCat = CATEGORIES.some((c) => c.id === initialCategory) ? initialCategory : "all";
  const [cat, setCat] = useState(validCat);
  const [balance, setBalance] = useState(Number(coinBalance || 0));
  const [activeOrder, setActiveOrder] = useState(null);
  const [utrInput, setUtrInput] = useState("");
  const [vpaCopied, setVpaCopied] = useState(false);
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
      setUtrInput("");
      setVpaCopied(false);
    } else {
      setMsg({ type: "err", text: res.error || "Could not create UPI order." });
    }
  }

  async function handleCopyVpa() {
    if (!activeOrder?.upiVpa) return;
    try {
      await navigator.clipboard.writeText(activeOrder.upiVpa);
      setVpaCopied(true);
      setTimeout(() => setVpaCopied(false), 2000);
    } catch {
      // Ignore
    }
  }

  async function handleSubmitUtr(e) {
    e.preventDefault();
    if (!activeOrder) return;
    setBusyId("utr");
    setMsg({ type: "", text: "" });
    const res = await submitOrderUtrAction(activeOrder.orderId, utrInput);
    setBusyId(null);
    if (res.ok && res.order) {
      setActiveOrder(res.order);
      setMsg({
        type: "ok",
        text: "12-digit UTR submitted! Admin will verify & unlock your item shortly.",
      });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Invalid UTR number." });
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

  async function handleBuyWithCoins(productId) {
    soundManager.play("click");
    setBusyId(`coins_${productId}`);
    setMsg({ type: "", text: "" });
    const res = await buyStoreItemWithCoinsAction(productId);
    setBusyId(null);
    if (res.ok) {
      soundManager.play("win");
      if (typeof res.newBalance === "number") setBalance(res.newBalance);
      setMsg({
        type: "ok",
        text: `Unlocked ${res.productName} for ${Number(res.coinPrice).toLocaleString()} Royal Coins!`,
      });
      router.refresh();
    } else {
      setMsg({ type: "err", text: res.error || "Could not unlock with coins." });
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
      {/* Live Coin Balance + Buy Coins Bar */}
      <div className="rounded-2xl bg-gradient-to-r from-amber-500/15 via-royal-900 to-royal-900 border border-gold-400/40 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center shrink-0">
            <Coins className="w-6 h-6 text-gold-400" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-slate-400">
              Your Royal Coin Balance
            </p>
            <p className="text-xl font-black text-gold-300">
              🪙 {balance.toLocaleString()} Coins
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCat("coin_pack")}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs shadow-gold active:scale-95 transition"
        >
          + Buy Coin Packs (UPI)
        </button>
      </div>

      {/* Fairness & Virtual Goods Notice */}
      <div className="rounded-2xl bg-purple-500/10 border border-purple-400/30 p-4 flex items-start gap-3 text-xs text-purple-100">
        <ShieldCheck className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
        <div>
          <p className="font-extrabold text-white">100% Fair Virtual Store (No Cash Withdrawal)</p>
          <p>
            Buy virtual Royal Coin Packs via verified UPI (QR + UTR / Gateway) and spend Coins on
            cosmetic skins, dice, board themes, VIP & tournaments. Virtual coins are non-withdrawable
            and NEVER affect dice randomness.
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
          const isCoinPack = item.category === "coin_pack";
          const owned = !isCoinPack ? ownedMap.get(item.productId) : null;
          const isVipActive = item.category === "subscription" && user.isVip;

          return (
            <div
              key={item.productId}
              className={`rounded-3xl p-5 flex flex-col justify-between gap-4 shadow-royal border ${
                isCoinPack
                  ? "bg-gradient-to-b from-amber-500/15 via-royal-900 to-royal-950 border-gold-400/45"
                  : "bg-royal-900 border-white/10"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="w-12 h-12 rounded-2xl bg-royal-800 border border-gold-400/30 flex items-center justify-center text-2xl">
                    {item.previewData?.badge || "✨"}
                  </span>
                  <span
                    className={`text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1 rounded-full border ${
                      isCoinPack
                        ? "bg-gold-500/20 text-gold-300 border-gold-400/40"
                        : "bg-royal-950 text-gold-300 border-white/10"
                    }`}
                  >
                    {isCoinPack
                      ? item.previewData?.bonusTag || "COIN PACK"
                      : item.category.replace("_", " ")}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-black text-white">{item.name}</h3>
                  {isCoinPack && item.coinsAmount > 0 && (
                    <p className="text-xs font-extrabold text-emerald-300 mt-0.5">
                      +{item.coinsAmount.toLocaleString()} Royal Coins Instant Credit
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-1">{item.description}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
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
                        : isCoinPack
                          ? `Buy ₹${item.priceInr} (UPI)`
                          : isVipActive
                            ? "Extend VIP (UPI)"
                            : "Buy via UPI"}
                    </button>
                  )}
                </div>

                {/* Alternative: Buy Cosmetic / VIP directly with Royal Coins */}
                {!isCoinPack && !owned && item.priceCoins > 0 && (
                  <button
                    type="button"
                    disabled={busyId === `coins_${item.productId}`}
                    onClick={() => handleBuyWithCoins(item.productId)}
                    className="w-full py-2 px-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-gold-400/30 text-gold-300 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
                  >
                    <Coins className="w-3.5 h-3.5" />
                    {busyId === `coins_${item.productId}`
                      ? "Unlocking..."
                      : `Unlock with ${item.priceCoins.toLocaleString()} Coins`}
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
                  <div className="bg-white rounded-2xl p-3 w-48 h-48 mx-auto flex items-center justify-center shadow">
                    <img
                      src={activeOrder.qrSvgDataUrl}
                      alt="Scannable UPI QR Code"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                {/* Safeguard-Free Copy UPI ID Box */}
                <div className="rounded-2xl bg-royal-950 border border-sky-400/35 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                        Pay ₹{activeOrder.amountInr} to UPI ID
                      </span>
                      <span className="block font-mono text-sm font-black text-sky-300 truncate">
                        {activeOrder.upiVpa || "ludoroyal@upi"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyVpa}
                      className="px-3 py-2 rounded-xl bg-sky-500 text-royal-950 font-black text-xs flex items-center gap-1 shrink-0"
                    >
                      {vpaCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {vpaCopied ? "Copied" : "Copy ID"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-snug">
                    <strong>Tip (No UPI Safeguard Block):</strong> Scan this QR or copy the UPI ID
                    and pay <strong>₹{activeOrder.amountInr}</strong> directly inside GPay / PhonePe
                    / Paytm, then enter your 12-digit UTR below.
                  </p>
                </div>

                {/* 12-Digit UTR Submission Form */}
                <form onSubmit={handleSubmitUtr} className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    Enter 12-Digit UTR / UPI Ref Number
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{12}"
                      maxLength={12}
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, "").slice(0, 12))}
                      placeholder="e.g. 434812345678"
                      className="flex-1 rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-gold-400"
                    />
                    <button
                      type="submit"
                      disabled={busyId === "utr" || utrInput.length !== 12}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 disabled:opacity-50 text-royal-950 font-black text-xs shrink-0"
                    >
                      {busyId === "utr" ? "..." : "Submit UTR"}
                    </button>
                  </div>
                </form>

                {activeOrder.provider === "upi_sandbox" && (
                  <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3 space-y-2">
                    <p className="text-[11px] text-amber-200 font-semibold text-center">
                      UPI Sandbox Test Mode (Instant Signed Webhook):
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busyId === "verify"}
                        onClick={() => handleSandboxVerify("verified")}
                        className="py-2 rounded-xl bg-emerald-500 text-royal-950 font-black text-xs"
                      >
                        Test Verify ✓
                      </button>
                      <button
                        type="button"
                        disabled={busyId === "verify"}
                        onClick={() => handleSandboxVerify("failed")}
                        className="py-2 rounded-xl bg-red-500/20 text-red-300 font-bold text-xs"
                      >
                        Test Fail ✕
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {activeOrder.status === "utr_submitted" && (
              <div className="text-center space-y-3 py-3">
                <Clock className="w-12 h-12 text-amber-400 mx-auto" />
                <p className="text-base font-black text-amber-300">UTR Submitted for Verification</p>
                <p className="text-xs text-slate-300">
                  UTR <span className="font-mono font-bold text-white">{activeOrder.utrNumber}</span>{" "}
                  is queued in Admin Payments. Once approved, your item unlocks automatically!
                </p>
                <button
                  type="button"
                  onClick={handlePollStatus}
                  className="px-5 py-2.5 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/15 text-xs font-bold text-white"
                >
                  Check Verification Status
                </button>
              </div>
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
