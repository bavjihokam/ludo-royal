"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { UserPlus } from "lucide-react";
import { registerAction } from "@/actions/auth";
import { AVATARS } from "@/lib/validation";
import { soundManager } from "@/lib/sound";

export default function RegisterForm({ initialRef = "" }) {
  const router = useRouter();
  const [avatar, setAvatar] = useState("crown");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    soundManager.play("click");
    setLoading(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    fd.set("avatar", avatar);
    const res = await registerAction(fd);
    setLoading(false);
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      setError(res.error || "Registration failed.");
    }
  }

  return (
    <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-gold-400/35 p-6 sm:p-8 shadow-royal space-y-5">
      <div className="text-center space-y-1.5">
        <h1 className="text-2xl font-black text-white">Create Royal Account</h1>
        <p className="text-xs text-slate-400">
          Claim your unique Player ID & compete on Global Leaderboards.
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
            Unique Username
          </label>
          <input
            name="username"
            type="text"
            required
            minLength={3}
            maxLength={20}
            placeholder="KingArjun"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Email Address
          </label>
          <input
            name="email"
            type="email"
            required
            placeholder="you@example.com"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Password (min 6 characters)
          </label>
          <input
            name="password"
            type="password"
            required
            minLength={6}
            placeholder="Create a strong password"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Select Avatar
          </label>
          <div className="grid grid-cols-5 gap-2">
            {AVATARS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAvatar(item.id)}
                className={`py-2 rounded-xl border text-xl transition ${
                  avatar === item.id
                    ? "bg-gold-500/20 border-gold-400 scale-105"
                    : "bg-royal-800/70 border-white/10"
                }`}
                title={item.label}
              >
                {item.emoji}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 block">
            Referral Code (optional)
          </label>
          <input
            name="referralCode"
            type="text"
            defaultValue={initialRef}
            maxLength={16}
            placeholder="LR-XXXXXX"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-2.5 text-sm font-mono text-gold-300 uppercase focus:outline-none focus:border-gold-400"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
        >
          <UserPlus className="w-4 h-4" />
          {loading ? "Creating Account..." : "Register & Play"}
        </button>
      </form>

      <p className="text-center text-xs text-slate-400">
        Already have an account?{" "}
        <Link href="/login" className="text-gold-300 font-bold hover:underline">
          Sign In
        </Link>
      </p>
    </div>
  );
}
