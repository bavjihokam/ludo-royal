"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Megaphone, Wrench, X } from "lucide-react";

const TONE_CLASSES = {
  gold: "from-amber-500/25 via-gold-500/20 to-amber-500/25 border-gold-400/40 text-gold-200",
  emerald: "from-emerald-600/25 via-teal-500/20 to-emerald-600/25 border-emerald-400/40 text-emerald-200",
  purple: "from-purple-600/25 via-fuchsia-500/20 to-purple-600/25 border-purple-400/40 text-purple-200",
  red: "from-red-600/30 via-rose-500/20 to-red-600/30 border-red-400/45 text-red-200",
};

export default function LiveOpsShell({ liveOps, children }) {
  const pathname = usePathname() || "/";
  const [dismissed, setDismissed] = useState(false);

  const isAdminRoute = pathname.startsWith("/admin");
  const isOfflineRoute = pathname.startsWith("/offline");
  const isGameRoute = pathname.startsWith("/game/");

  // Maintenance gate applies ONLY to regular player pages (never blocks Admin or Offline Arena!)
  if (liveOps?.maintenanceMode && !isAdminRoute && !isOfflineRoute) {
    return (
      <div className="min-h-[82dvh] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full rounded-3xl bg-royal-900/95 border-2 border-gold-400/50 p-7 text-center space-y-4 shadow-royal">
          <div className="w-16 h-16 rounded-2xl bg-gold-500/20 text-gold-300 flex items-center justify-center mx-auto">
            <Wrench className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-black text-white">Royal Maintenance</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            {liveOps.maintenanceMessage || "We are upgrading Ludo Royal. Back shortly!"}
          </p>
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/offline"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold"
            >
              🎲 Play Offline Mode Meanwhile
            </Link>
            <Link
              href="/admin/login"
              className="text-xs text-slate-400 hover:text-gold-300 font-semibold pt-1"
            >
              Administrator Login →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const showBanner =
    !dismissed &&
    !isAdminRoute &&
    !isGameRoute &&
    liveOps?.announcementEnabled &&
    liveOps?.announcementText;

  const toneClass = TONE_CLASSES[liveOps?.announcementTone] || TONE_CLASSES.gold;

  return (
    <>
      {showBanner && (
        <div className={`w-full bg-gradient-to-r ${toneClass} border-b px-3 py-2`}>
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 text-xs sm:text-sm font-extrabold">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 shrink-0" />
              {liveOps.announcementLink ? (
                <Link href={liveOps.announcementLink} className="truncate underline-offset-2 hover:underline">
                  {liveOps.announcementText}
                </Link>
              ) : (
                <span className="truncate">{liveOps.announcementText}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="p-1 rounded-lg hover:bg-white/10 shrink-0"
              aria-label="Dismiss announcement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {children}
    </>
  );
}
