"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogIn, Sparkles } from "lucide-react";
import { guestLoginAction, loginAction } from "@/actions/auth";
import { soundManager } from "@/lib/sound";

export default function LoginForm() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    soundManager.play("click");
    setLoading(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    const res = await loginAction(fd);
    setLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setError(res.error || "Login failed.");
    }
  }

  async function handleGuest() {
    soundManager.play("click");
    setGuestLoading(true);
    setError("");
    const res = await guestLoginAction();
    setGuestLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setError(res.error || "Guest login failed.");
    }
  }

  return (
    <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-gold-400/35 p-6 sm:p-8 shadow-royal space-y-6">
      <div className="text-center space-y-2">
        <img
          src="/icons/crown.svg"
          alt="Ludo Royal"
          className="w-14 h-14 mx-auto rounded-2xl shadow-gold"
        />
        <h1 className="text-2xl font-black text-white">Welcome Back</h1>
        <p className="text-xs text-slate-400">
          Sign in to sync your Ludo Royal rank, friends & match history.
        </p>
      </div>

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-4 py-3 text-xs text-red-200 font-semibold">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Username or Email
          </label>
          <input
            name="identifier"
            type="text"
            required
            autoComplete="username"
            placeholder="royalplayer or you@example.com"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Password
          </label>
          <input
            name="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
        >
          <LogIn className="w-4 h-4" />
          {loading ? "Signing In..." : "Sign In"}
        </button>
      </form>

      <div className="relative text-center">
        <span className="text-[11px] uppercase tracking-widest text-slate-500 bg-royal-900 px-3 relative z-10">
          or
        </span>
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
      </div>

      <button
        type="button"
        onClick={handleGuest}
        disabled={guestLoading}
        className="w-full py-3 rounded-2xl bg-royal-800 hover:bg-royal-700 border border-white/15 text-white font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition"
      >
        <Sparkles className="w-4 h-4 text-gold-300" />
        {guestLoading ? "Creating Guest Profile..." : "Continue as Guest"}
      </button>

      <p className="text-center text-xs text-slate-400">
        New to Ludo Royal?{" "}
        <Link href="/register" className="text-gold-300 font-bold hover:underline">
          Create Free Account
        </Link>
      </p>
    </div>
  );
}
