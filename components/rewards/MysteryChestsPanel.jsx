"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import ConfettiOverlay from "@/components/common/ConfettiOverlay";
import { openMysteryChestAction } from "@/actions/chests";
import { soundManager } from "@/lib/sound";
import { useLang } from "@/components/common/LanguageProvider";

export default function MysteryChestsPanel({ initialStatus }) {
  const router = useRouter();
  const { t } = useLang();
  const [status, setStatus] = useState(initialStatus);
  const [shaking, setShaking] = useState(false);
  const [dropResult, setDropResult] = useState(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [error, setError] = useState("");

  async function handleOpen() {
    if (shaking || status.availableCount <= 0) return;
    setShaking(true);
    setError("");
    setDropResult(null);
    soundManager.play("dice");

    const res = await openMysteryChestAction();
    setTimeout(() => {
      setShaking(false);
      if (res.ok) {
        soundManager.play("win");
        setDropResult(res);
        setConfettiKey(Date.now());
        if (res.status) setStatus(res.status);
        router.refresh();
      } else {
        setError(res.error || "Could not open chest.");
        if (res.status) setStatus(res.status);
      }
    }, 520);
  }

  return (
    <div className="rounded-3xl bg-gradient-to-br from-amber-950/55 via-royal-900 to-purple-950/50 border border-gold-400/45 p-5 shadow-royal space-y-4">
      <ConfettiOverlay triggerKey={confettiKey} intensity="mini" />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-gold-500/20 text-gold-300">
            <Sparkles className="w-3 h-3" /> {t("mysteryChestsTag")}
          </span>
          <h3 className="text-lg font-black text-white mt-1">
            {status.nextChest.emoji} {status.nextChest.name}
          </h3>
          <p className="text-xs text-slate-300">
            Every 3 match wins unlocks a Bronze, Silver, or Royal Gold Chest (up to 2,000 Coins!)
          </p>
        </div>

        <button
          type="button"
          disabled={shaking || status.availableCount <= 0}
          onClick={handleOpen}
          className={`px-5 py-3 rounded-2xl font-black text-xs sm:text-sm transition active:scale-95 ${
            status.availableCount > 0
              ? "bg-gradient-to-r from-gold-400 to-amber-500 text-royal-950 shadow-gold"
              : "bg-royal-800 text-slate-400 border border-white/10 cursor-not-allowed"
          } ${shaking ? "animate-bounce" : ""}`}
        >
          {shaking
            ? t("opening")
            : status.availableCount > 0
              ? `🎁 ${t("openChest")} (${status.availableCount})`
              : `🔒 ${t("locked")} (${status.winsTowardNext}/3)`}
        </button>
      </div>

      {/* Win Progress Bar toward Next Chest */}
      <div className="space-y-1">
        <div className="flex justify-between text-[11px] font-bold text-slate-300">
          <span>Wins toward next chest: {status.winsTowardNext} / 3</span>
          <span>Chests Opened: {status.openedCount}</span>
        </div>
        <div className="h-2 rounded-full bg-royal-950 overflow-hidden border border-white/10">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-gold-500 transition-all"
            style={{ width: `${Math.round((status.winsTowardNext / 3) * 100)}%` }}
          />
        </div>
      </div>

      {dropResult && (
        <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/50 px-4 py-3 text-xs sm:text-sm font-black text-emerald-200">
          {dropResult.message}
        </div>
      )}
      {error && <p className="text-xs font-bold text-red-300">{error}</p>}
    </div>
  );
}
