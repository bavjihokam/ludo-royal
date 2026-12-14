"use client";

import { useState } from "react";
import { Check, Copy, Share2, Users } from "lucide-react";
import { useLang } from "@/components/common/LanguageProvider";

export default function ReferralInviteCard({ referralCode }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);

  function getInviteUrl() {
    if (typeof window === "undefined") {
      return `https://ludo-royal-blue.vercel.app/register?ref=${encodeURIComponent(referralCode || "")}`;
    }
    return `${window.location.origin}/register?ref=${encodeURIComponent(referralCode || "")}`;
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(getInviteUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  function handleWhatsApp() {
    const text = `👑 Play LUDO ROYAL with me! Use my invite link to sign up & get FREE Royal Coins:\n${getInviteUrl()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  return (
    <div className="rounded-3xl bg-gradient-to-br from-emerald-950/60 to-royal-900 border border-emerald-400/35 p-4 sm:p-5 space-y-3 shadow-royal">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">{t("inviteFriendsTitle")}</h3>
            <p className="text-[11px] text-slate-300">
              Share your 1-tap link — both you & your friend receive automatic Referral Bonus Coins!
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-royal-950 border border-emerald-400/40 font-mono text-xs font-black text-emerald-300 shrink-0">
          {referralCode}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="py-2.5 px-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? t("linkCopied") : t("copyInviteLink")}
        </button>
        <button
          type="button"
          onClick={handleWhatsApp}
          className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-royal-950 font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Share2 className="w-3.5 h-3.5" />
          {t("shareWhatsApp")}
        </button>
      </div>
    </div>
  );
}
