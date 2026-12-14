"use client";

// Client-Side Sound Effects & Optional Background Ambience Engine

const SOUND_URLS = {
  dice: "/sounds/dice.wav",
  move: "/sounds/move.wav",
  capture: "/sounds/capture.wav",
  safe: "/sounds/safe.wav",
  win: "/sounds/win.wav",
  click: "/sounds/click.wav",
};

const STORAGE_KEY = "ludo_royal_audio_prefs";

class SoundManager {
  constructor() {
    this.prefs = {
      soundEnabled: true,
      musicEnabled: false,
      volume: 0.75,
      vibrationEnabled: true,
    };
    this.cache = new Map();
    this.audioCtx = null;
    this.musicTimer = null;
    this.musicNoteIdx = 0;

    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          this.prefs = { ...this.prefs, ...JSON.parse(saved) };
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  getPrefs() {
    return { ...this.prefs };
  }

  updatePrefs(partial) {
    this.prefs = { ...this.prefs, ...partial };
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
      } catch {
        // Ignore
      }
    }
    if (this.prefs.musicEnabled && this.prefs.soundEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
    return this.getPrefs();
  }

  play(name) {
    if (typeof window === "undefined") return;

    // Trigger Android haptic vibration even when sound is muted (prefers Native APK bridge when available!)
    if (this.prefs.vibrationEnabled) {
      try {
        const nativeBridge = window.LudoRoyalNative;
        if (nativeBridge && typeof nativeBridge.vibrate === "function") {
          const ms =
            name === "win" ? 110 : name === "capture" ? 65 : name === "dice" ? 26 : name === "safe" ? 32 : 14;
          nativeBridge.vibrate(ms);
        } else if (typeof navigator !== "undefined" && navigator.vibrate) {
          if (name === "capture") navigator.vibrate([35, 25, 55]);
          else if (name === "win") navigator.vibrate([60, 40, 60, 40, 120]);
          else if (name === "dice") navigator.vibrate(22);
          else if (name === "safe") navigator.vibrate([18, 20, 28]);
          else if (name === "move") navigator.vibrate(12);
        }
      } catch {
        // Ignore vibration block
      }
    }

    if (!this.prefs.soundEnabled || this.prefs.volume <= 0) return;

    const url = SOUND_URLS[name];
    if (!url) return;

    try {
      let base = this.cache.get(name);
      if (!base) {
        base = new Audio(url);
        base.preload = "auto";
        this.cache.set(name, base);
      }
      const instance = base.cloneNode(true);
      instance.volume = Math.max(0, Math.min(1, this.prefs.volume));
      instance.play().catch(() => {});
    } catch {
      // Ignore autoplay blocks until user interacts
    }
  }

  ensureContext() {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.audioCtx = new Ctx();
    }
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  startMusic() {
    if (typeof window === "undefined" || this.musicTimer) return;
    // Soft ambient pentatonic harp progression
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0];
    this.musicTimer = setInterval(() => {
      if (!this.prefs.musicEnabled || !this.prefs.soundEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== "running") return;

      const freq = scale[this.musicNoteIdx % scale.length];
      this.musicNoteIdx += 1;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;

      const vol = Math.max(0.01, this.prefs.volume * 0.055);
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    }, 900);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundManager = new SoundManager();
