"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock, Shield } from "lucide-react";
import { adminLoginAction } from "@/actions/admin-auth";

export default function AdminLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await adminLoginAction(new FormData(e.currentTarget));
    setLoading(false);
    if (res.ok) {
      router.push("/admin/dashboard");
      router.refresh();
    } else {
      setError(res.error || "Login failed.");
    }
  }

  return (
    <main className="min-h-screen bg-[#060914] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-gold-400/40 p-7 space-y-6 shadow-royal">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-gold-400 to-amber-600 text-royal-950 flex items-center justify-center mx-auto shadow-gold">
            <Shield className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black text-white">Super Admin Portal</h1>
          <p className="text-xs text-slate-400">
            Isolated RBAC-protected login for Ludo Royal Administrators
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/15 border border-red-400/40 px-4 py-3 text-xs text-red-200 font-bold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="text-xs font-bold uppercase text-slate-300 block">
              Admin Username or Email
            </label>
            <input
              name="identifier"
              required
              placeholder="royaladmin or admin@ludoroyal.app"
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-bold uppercase text-slate-300 block">
              Admin Password
            </label>
            <input
              name="password"
              type="password"
              required
              placeholder="••••••••"
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2"
          >
            <Lock className="w-4 h-4" />
            {loading ? "Authenticating..." : "Sign In to Admin Console"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          <Link href="/" className="text-slate-300 hover:text-gold-300">
            ← Return to Ludo Royal Game
          </Link>
        </p>
      </div>
    </main>
  );
}
