"use client";

import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";

export default function PwaRegister() {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    setIsOffline(!navigator.onLine);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return (
    <>
      {isOffline && (
        <div className="fixed top-0 inset-x-0 z-50 bg-red-600/95 text-white text-xs font-semibold py-2 px-4 flex items-center justify-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4" />
          <span>Network disconnected — reconnecting automatically when back online...</span>
        </div>
      )}

      {installPrompt && !dismissed && (
        <div className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:w-80 z-40 bg-royal-800/95 backdrop-blur border border-gold-500/40 rounded-2xl p-3.5 shadow-royal flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icons/icon-192.png"
              alt="Ludo Royal"
              className="w-10 h-10 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">Install Ludo Royal</p>
              <p className="text-xs text-slate-300 truncate">Fullscreen Android app experience</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleInstall}
              className="px-3 py-2 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-bold text-xs flex items-center gap-1 active:scale-95 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Install
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="p-2 text-slate-400 hover:text-white text-xs"
              aria-label="Dismiss install banner"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </>
  );
}
