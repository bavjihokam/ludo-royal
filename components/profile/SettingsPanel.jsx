"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellOff, Maximize2, Music, Save, Smartphone, Trash2, Volume2, Zap } from "lucide-react";
import { soundManager } from "@/lib/sound";
import { updateSettingsAction } from "@/actions/auth";
import {
  clearMyNotificationsAction,
  deleteMyAccountAction,
} from "@/actions/delete-actions";

export default function SettingsPanel({ user }) {
  const router = useRouter();
  const [prefs, setPrefs] = useState({
    soundEnabled: user?.settings?.soundEnabled !== false,
    musicEnabled: Boolean(user?.settings?.musicEnabled),
    volume: typeof user?.settings?.volume === "number" ? user.settings.volume : 0.75,
    autoMoveSingle: user?.settings?.autoMoveSingle !== false,
    vibrationEnabled: user?.settings?.vibrationEnabled !== false,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    const local = soundManager.getPrefs();
    setPrefs((prev) => ({
      ...prev,
      soundEnabled: user?.settings ? user.settings.soundEnabled !== false : local.soundEnabled,
      musicEnabled: user?.settings ? Boolean(user.settings.musicEnabled) : local.musicEnabled,
      volume: typeof user?.settings?.volume === "number" ? user.settings.volume : local.volume,
    }));
  }, [user]);

  function applyLocal(next) {
    setPrefs(next);
    soundManager.updatePrefs(next);
  }

  async function handleSave() {
    soundManager.play("click");
    soundManager.updatePrefs(prefs);
    if (!user) {
      setSavedMsg("Saved locally on this device!");
      setTimeout(() => setSavedMsg(""), 2000);
      return;
    }
    setSaving(true);
    const res = await updateSettingsAction(prefs);
    setSaving(false);
    setSavedMsg(res.ok ? "Settings synced to your account!" : res.error || "Save failed.");
    setTimeout(() => setSavedMsg(""), 2500);
  }

  function enterFullscreen() {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  return (
    <div className="rounded-3xl bg-royal-900 border border-white/10 p-5 sm:p-6 space-y-5 shadow-royal">
      {/* Sound Effects */}
      <div className="flex items-center justify-between gap-4 py-2 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Volume2 className="w-5 h-5 text-gold-400" />
          <div>
            <p className="text-sm font-bold text-white">Sound Effects</p>
            <p className="text-xs text-slate-400">Dice roll, token hops, captures & victory chimes</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => applyLocal({ ...prefs, soundEnabled: !prefs.soundEnabled })}
          className={`w-12 h-7 rounded-full p-1 transition ${
            prefs.soundEnabled ? "bg-emerald-500" : "bg-slate-700"
          }`}
          aria-label="Toggle Sound Effects"
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
              prefs.soundEnabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Background Music */}
      <div className="flex items-center justify-between gap-4 py-2 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Music className="w-5 h-5 text-purple-400" />
          <div>
            <p className="text-sm font-bold text-white">Royal Ambient Music</p>
            <p className="text-xs text-slate-400">Soft background melody while playing</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => applyLocal({ ...prefs, musicEnabled: !prefs.musicEnabled })}
          className={`w-12 h-7 rounded-full p-1 transition ${
            prefs.musicEnabled ? "bg-emerald-500" : "bg-slate-700"
          }`}
          aria-label="Toggle Background Music"
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
              prefs.musicEnabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Master Volume */}
      <div className="space-y-2 py-2 border-b border-white/10">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-white">
            Master Volume ({Math.round(prefs.volume * 100)}%)
          </span>
          <button
            type="button"
            onClick={() => soundManager.play("dice")}
            className="text-xs px-3 py-1 rounded-lg bg-royal-800 border border-white/10 text-gold-300 font-bold"
          >
            Test Sound
          </button>
        </div>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={prefs.volume}
          onChange={(e) => applyLocal({ ...prefs, volume: Number(e.target.value) })}
          className="w-full accent-gold-400"
        />
      </div>

      {/* Auto-Move Single Valid Token */}
      <div className="flex items-center justify-between gap-4 py-2 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Zap className="w-5 h-5 text-cyan-400" />
          <div>
            <p className="text-sm font-bold text-white">Auto-Move Single Choice</p>
            <p className="text-xs text-slate-400">Automatically move when only one token is legal</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => applyLocal({ ...prefs, autoMoveSingle: !prefs.autoMoveSingle })}
          className={`w-12 h-7 rounded-full p-1 transition ${
            prefs.autoMoveSingle ? "bg-emerald-500" : "bg-slate-700"
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
              prefs.autoMoveSingle ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Haptic Vibration */}
      <div className="flex items-center justify-between gap-4 py-2 border-b border-white/10">
        <div className="flex items-center gap-3">
          <Smartphone className="w-5 h-5 text-emerald-400" />
          <div>
            <p className="text-sm font-bold text-white">Android Haptic Vibration</p>
            <p className="text-xs text-slate-400">Tactile feedback on dice rolls & captures</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => applyLocal({ ...prefs, vibrationEnabled: !prefs.vibrationEnabled })}
          className={`w-12 h-7 rounded-full p-1 transition ${
            prefs.vibrationEnabled ? "bg-emerald-500" : "bg-slate-700"
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
              prefs.vibrationEnabled ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {/* Fullscreen helper */}
      <div className="flex items-center justify-between gap-4 py-1">
        <div className="flex items-center gap-3">
          <Maximize2 className="w-5 h-5 text-blue-400" />
          <div>
            <p className="text-sm font-bold text-white">Fullscreen Mode</p>
            <p className="text-xs text-slate-400">Hide browser bars for immersive Android play</p>
          </div>
        </div>
        <button
          type="button"
          onClick={enterFullscreen}
          className="px-3.5 py-2 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-xs font-bold text-white"
        >
          Enter Fullscreen
        </button>
      </div>

      {savedMsg && (
        <p className="text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 rounded-xl px-4 py-2.5">
          {savedMsg}
        </p>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={handleSave}
        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
      >
        <Save className="w-4 h-4" />
        {saving ? "Saving..." : "Save Settings"}
      </button>

      {user && (
        <div className="pt-4 border-t border-white/10 space-y-3">
          <p className="text-xs uppercase tracking-widest font-black text-red-300">
            Data & Account Management
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm("Clear all your notifications?")) return;
                const res = await clearMyNotificationsAction();
                setSavedMsg(res.ok ? "All notifications cleared!" : res.error || "Failed.");
                setTimeout(() => setSavedMsg(""), 2500);
              }}
              className="py-3 px-4 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-xs font-bold text-slate-200 flex items-center justify-center gap-2"
            >
              <BellOff className="w-4 h-4 text-amber-300" />
              Clear Notifications
            </button>
            <button
              type="button"
              onClick={async () => {
                if (
                  !window.confirm(
                    "PERMANENTLY DELETE your Ludo Royal account, wallet, stats & history? This cannot be undone!"
                  )
                )
                  return;
                const res = await deleteMyAccountAction();
                if (res.ok) {
                  router.push("/");
                  router.refresh();
                } else {
                  setSavedMsg(res.error || "Could not delete account.");
                }
              }}
              className="py-3 px-4 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-xs font-extrabold text-red-300 flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Delete My Account
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
