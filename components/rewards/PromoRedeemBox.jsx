"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ticket } from "lucide-react";
import { redeemPromoCodeAction } from "@/actions/promos";
import { soundManager } from "@/lib/sound";
import { useLang } from "@/components/common/LanguageProvider";

export default function PromoRedeemBox() {
  const router = useRouter();
  const { t } = useLang();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);

  async function handleRedeem(e) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setMsg("");
    soundManager.play("click");
    const res = await redeemPromoCodeAction(code);
    setBusy(false);
    if (res.ok) {
      soundManager.play("win");
      setOk(true);
      setMsg(res.message || "Promo redeemed!");
      setCode("");
      router.refresh();
    } else {
      setOk(false);
      setMsg(res.error || "Could not redeem code.");
    }
  }

  return (
    <form
      onSubmit={handleRedeem}
      className="rounded-3xl bg-gradient-to-br from-royal-800/95 to-royal-900 border border-gold-400/35 p-4 sm:p-5 space-y-3 shadow-royal"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-gold-500/20 text-gold-300 flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">{t("redeemPromoTitle")}</h3>
            <p className="text-[11px] text-slate-300">
              Try <span className="font-mono text-gold-300 font-black">ROYAL500</span> for 500 Free Coins!
            </p>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ENTER CODE (e.g. ROYAL500)"
          maxLength={24}
          className="flex-1 min-w-0 rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm font-mono font-bold text-white uppercase placeholder:text-slate-500 focus:outline-none focus:border-gold-400"
        />
        <button
          type="submit"
          disabled={busy || !code.trim()}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 disabled:opacity-50 text-royal-950 font-black text-xs sm:text-sm shrink-0 active:scale-95 transition"
        >
          {busy ? "..." : t("redeemBtn")}
        </button>
      </div>

      {msg && (
        <p className={`text-xs font-bold ${ok ? "text-emerald-300" : "text-red-300"}`}>{msg}</p>
      )}
    </form>
  );
}
