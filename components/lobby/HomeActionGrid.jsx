"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BookOpen,
  Bot,
  Coins,
  Crown,
  Eye,
  Gift,
  Globe,
  History,
  KeyRound,
  Receipt,
  Settings,
  Share2,
  Shield,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Trophy,
  User,
  Users,
  WifiOff,
  Zap,
} from "lucide-react";
import { useLang } from "@/components/common/LanguageProvider";
import { createAIMatchAction, createLocalMatchAction } from "@/actions/game";
import { guestLoginAction } from "@/actions/auth";
import { soundManager } from "@/lib/sound";

export default function HomeActionGrid({ user }) {
  const router = useRouter();
  const { t } = useLang();
  const [aiModal, setAiModal] = useState(false);
  const [localModal, setLocalModal] = useState(false);
  const [botCount, setBotCount] = useState(1);
  const [difficulty, setDifficulty] = useState("medium");
  const [aiVariant, setAiVariant] = useState("classic");
  const [localCount, setLocalCount] = useState(2);
  const [localVariant, setLocalVariant] = useState("classic");
  const [localNames, setLocalNames] = useState([
    user?.username || "Player 1",
    "Player 2",
    "Player 3",
    "Player 4",
  ]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function ensureSignedIn() {
    if (user) return true;
    const res = await guestLoginAction();
    if (!res.ok) {
      setError(res.error || "Please sign in first.");
      return false;
    }
    router.refresh();
    return true;
  }

  async function handleStartAI() {
    soundManager.play("click");
    setLoading(true);
    setError("");
    const ok = await ensureSignedIn();
    if (!ok) {
      setLoading(false);
      return;
    }
    const res = await createAIMatchAction({
      botCount: aiVariant === "team2v2" ? 3 : botCount,
      difficulty,
      variant: aiVariant,
    });
    setLoading(false);
    if (res.ok && res.matchId) {
      router.push(`/game/${res.matchId}`);
    } else {
      setError(res.error || "Could not start AI match.");
    }
  }

  async function handleStartLocal() {
    soundManager.play("click");
    setLoading(true);
    setError("");
    const ok = await ensureSignedIn();
    if (!ok) {
      setLoading(false);
      return;
    }
    const res = await createLocalMatchAction({
      playerNames: localNames.slice(0, localVariant === "team2v2" ? 4 : localCount),
      variant: localVariant,
    });
    setLoading(false);
    if (res.ok && res.matchId) {
      router.push(`/game/${res.matchId}`);
    } else {
      setError(res.error || "Could not start local match.");
    }
  }

  async function handleGuestQuickStart() {
    soundManager.play("click");
    setLoading(true);
    setError("");
    const res = await guestLoginAction();
    setLoading(false);
    if (res.ok) {
      router.refresh();
    } else {
      setError(res.error || "Could not create guest session.");
    }
  }

  return (
    <div className="space-y-6">
      {/* Guest / Auth Callout if not signed in */}
      {!user && (
        <div className="rounded-3xl bg-gradient-to-r from-royal-800 via-royal-700 to-royal-800 border border-gold-400/40 p-5 shadow-royal flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <div className="w-12 h-12 rounded-2xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-gold-300" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Ready to Rule the Board?</h2>
              <p className="text-xs text-slate-300">
                Sign in to save ranks & friends, or jump straight in with instant Guest Play.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleGuestQuickStart}
              disabled={loading}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-extrabold text-xs sm:text-sm shadow-gold active:scale-95 transition"
            >
              {loading ? "Starting..." : "Play as Guest"}
            </button>
            <Link
              href="/login"
              className="flex-1 sm:flex-initial text-center px-4 py-2.5 rounded-xl bg-royal-900 hover:bg-royal-950 border border-white/15 text-white font-bold text-xs sm:text-sm transition"
            >
              Sign In
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-xs text-red-200 font-semibold">
          {error}
        </div>
      )}

      {/* Primary Game Modes Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs uppercase tracking-widest font-extrabold text-gold-300">
            Play Arenas
          </h2>
          <span className="text-[11px] text-slate-400">Real-Time Server-Authoritative Engine</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {/* 1. Play Online */}
          <Link
            href="/lobby?tab=online"
            onClick={() => soundManager.play("click")}
            className="group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-blue-600 via-indigo-700 to-royal-900 border border-blue-400/40 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <Globe className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Play Online</h3>
              <p className="text-sm text-blue-100/90 mt-0.5">2P & 4P global real-time tables</p>
            </div>
          </Link>

          {/* 2. Quick Match */}
          <Link
            href="/lobby?tab=quick"
            onClick={() => soundManager.play("click")}
            className="group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-amber-500 via-orange-600 to-red-800 border border-gold-300/50 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <Zap className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Quick Match</h3>
              <p className="text-sm text-amber-100/95 mt-0.5">Instant 1v1 live matchmaking</p>
            </div>
          </Link>

          {/* 3. Play With Friends */}
          <Link
            href="/lobby?tab=private"
            onClick={() => soundManager.play("click")}
            className="group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-emerald-600 via-teal-700 to-royal-900 border border-emerald-400/40 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <Users className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Play With Friends</h3>
              <p className="text-sm text-emerald-100/90 mt-0.5">Invite friends & share room code</p>
            </div>
          </Link>

          {/* 4. Private Room */}
          <Link
            href="/lobby?tab=private&action=join"
            onClick={() => soundManager.play("click")}
            className="group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-purple-600 via-violet-700 to-royal-900 border border-purple-400/40 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <KeyRound className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Private Room</h3>
              <p className="text-sm text-purple-100/90 mt-0.5">Create or enter 6-digit code</p>
            </div>
          </Link>

          {/* 5. Play Computer (AI) */}
          <button
            type="button"
            onClick={() => {
              soundManager.play("click");
              setAiModal(true);
            }}
            className="text-left group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-rose-600 via-red-700 to-royal-900 border border-rose-400/40 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <Bot className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Play Computer</h3>
              <p className="text-sm text-rose-100/90 mt-0.5">Easy, Medium & Hard Royal AI</p>
            </div>
          </button>

          {/* 6. Local Multiplayer */}
          <button
            type="button"
            onClick={() => {
              soundManager.play("click");
              setLocalModal(true);
            }}
            className="text-left group relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-cyan-600 via-sky-700 to-royal-900 border border-cyan-400/40 shadow-royal flex sm:flex-col items-center sm:items-start gap-4 sm:gap-0 active:scale-[0.98] transition"
          >
            <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center sm:mb-3 shrink-0 group-hover:scale-110 transition">
              <Smartphone className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-white">Local Multiplayer</h3>
              <p className="text-sm text-cyan-100/90 mt-0.5">Pass & Play for 2–4 players</p>
            </div>
          </button>
        </div>
      </section>

      {/* Featured Arena Shortcuts: Tournaments & Daily Spin Wheel */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          href="/tournaments"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-amber-600/25 via-royal-900 to-royal-900 border border-gold-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-gold-400 to-amber-600 text-royal-950 flex items-center justify-center shrink-0 shadow-gold">
              <Trophy className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-gold-300">
                NEW • Knockout Cup
              </span>
              <h3 className="text-base font-black text-white truncate">Royal Tournaments</h3>
              <p className="text-xs text-slate-300 truncate">4P & 8P Brackets • Win Demo Coin Prizes</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-gold-500 text-royal-950 font-black text-xs shrink-0">
            Enter
          </span>
        </Link>

        <Link
          href="/rewards"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-purple-600/25 via-royal-900 to-royal-900 border border-purple-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-purple-400 to-fuchsia-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-purple-300">
                FREE DAILY SPIN
              </span>
              <h3 className="text-base font-black text-white truncate">Royal Spin Wheel</h3>
              <p className="text-xs text-slate-300 truncate">Spin Daily • Up to 1,000 Coins + XP</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-purple-500 text-white font-black text-xs shrink-0">
            Spin
          </span>
        </Link>

        <Link
          href="/season-pass"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-sky-600/25 via-royal-900 to-royal-900 border border-sky-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-sky-300">
                SEASON 1 • 15 TIERS
              </span>
              <h3 className="text-base font-black text-white truncate">Royal Season Pass</h3>
              <p className="text-xs text-slate-300 truncate">Free + VIP Track • Earn Coins Every Match</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-sky-500 text-royal-950 font-black text-xs shrink-0">
            Open
          </span>
        </Link>

        <Link
          href="/clubs"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-emerald-600/25 via-royal-900 to-royal-900 border border-emerald-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-royal-950 flex items-center justify-center shrink-0">
              <Shield className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-emerald-300">
                CLANS • LIVE CHAT
              </span>
              <h3 className="text-base font-black text-white truncate">Royal Clubs</h3>
              <p className="text-xs text-slate-300 truncate">Create or Join a Club & Climb Ranks</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-500 text-royal-950 font-black text-xs shrink-0">
            Join
          </span>
        </Link>

        <Link
          href="/snakes"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-teal-600/25 via-royal-900 to-royal-900 border border-teal-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-royal-950 flex items-center justify-center shrink-0 text-2xl">
              🐍
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-teal-300">
                NEW GAME #2 • SAANP SEEDHI
              </span>
              <h3 className="text-base font-black text-white truncate">{t("snakesLadders")}</h3>
              <p className="text-xs text-slate-300 truncate">{t("snakesSub")}</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-teal-400 text-royal-950 font-black text-xs shrink-0">
            Play
          </span>
        </Link>

        <Link
          href="/watch"
          onClick={() => soundManager.play("click")}
          className="rounded-3xl p-4 sm:p-5 bg-gradient-to-r from-red-600/25 via-royal-900 to-royal-900 border border-red-400/45 flex items-center justify-between gap-3 active:scale-[0.98] transition shadow-royal"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white flex items-center justify-center shrink-0">
              <Eye className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase tracking-widest font-black text-red-300">
                ROYAL TV • SPECTATE
              </span>
              <h3 className="text-base font-black text-white truncate">{t("watchLive")}</h3>
              <p className="text-xs text-slate-300 truncate">{t("watchLiveSub")}</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-red-500 text-white font-black text-xs shrink-0">
            Watch
          </span>
        </Link>

        <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <Link
            href="/offline"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-3.5 bg-royal-900/90 hover:bg-royal-800 border border-white/15 flex items-center gap-3 active:scale-[0.99] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-800 border border-white/10 text-gold-300 flex items-center justify-center shrink-0">
              <WifiOff className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-black text-white truncate">{t("offlineArena")}</h3>
              <p className="text-[11px] text-slate-400 truncate">VS AI & Pass & Play</p>
            </div>
          </Link>

          <Link
            href="/guide"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-3.5 bg-royal-900/90 hover:bg-royal-800 border border-white/15 flex items-center gap-3 active:scale-[0.99] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-black text-white truncate">{t("howToPlay")}</h3>
              <p className="text-[11px] text-slate-400 truncate">Hindi & English Rules</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => {
              soundManager.play("click");
              const shareUrl = user?.playerId
                ? `https://ludo-royal-blue.vercel.app/register?ref=${user.playerId}`
                : "https://ludo-royal-blue.vercel.app";
              const msg = `👑 Play LUDO ROYAL & Snakes & Ladders with live voice chat! Join me: ${shareUrl}`;
              if (typeof window !== "undefined" && window.LudoRoyalNative?.shareText) {
                window.LudoRoyalNative.shareText("Share Ludo Royal", msg);
              } else if (typeof navigator !== "undefined" && navigator.share) {
                navigator.share({ title: "Ludo Royal", text: msg, url: shareUrl }).catch(() => {});
              } else {
                window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
              }
            }}
            className="rounded-2xl p-3.5 bg-royal-900/90 hover:bg-royal-800 border border-gold-400/35 flex items-center gap-3 text-left active:scale-[0.99] transition"
          >
            <div className="w-10 h-10 rounded-xl bg-gold-500/20 border border-gold-400/40 text-gold-300 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-black text-gold-300 truncate">Share Ludo Royal</h3>
              <p className="text-[11px] text-slate-400 truncate">Invite & earn Bonus Coins</p>
            </div>
          </button>
        </div>
      </section>

      {/* Secondary Hub Tiles (Rewards, Store, Wallets, Leaderboard, Profile, History, Settings) */}
      <section className="space-y-3">
        <h2 className="text-sm uppercase tracking-wider font-extrabold text-gold-300">
          Rewards, Store & Wallets
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            href="/rewards"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-amber-500/20 to-royal-900 hover:bg-royal-800 border border-gold-400/35 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <Gift className="w-7 h-7 text-gold-400" />
            <span className="text-base font-extrabold text-white">Daily Rewards</span>
            <span className="text-xs text-slate-300">7-Day Calendar & Streaks</span>
          </Link>

          <Link
            href="/store"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-purple-500/20 to-royal-900 hover:bg-royal-800 border border-purple-400/35 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <ShoppingBag className="w-7 h-7 text-purple-300" />
            <span className="text-base font-extrabold text-white">Premium Store</span>
            <span className="text-xs text-slate-300">Skins, Themes & VIP</span>
          </Link>

          <Link
            href="/wallet"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-emerald-500/15 to-royal-900 hover:bg-royal-800 border border-emerald-400/30 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <Coins className="w-7 h-7 text-emerald-400" />
            <span className="text-base font-extrabold text-white">Game Wallet</span>
            <span className="text-xs text-slate-300">Free Demo Coins Only</span>
          </Link>

          <Link
            href="/payments"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-sky-500/15 to-royal-900 hover:bg-royal-800 border border-sky-400/30 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <Receipt className="w-7 h-7 text-sky-300" />
            <span className="text-base font-extrabold text-white">Payment Wallet</span>
            <span className="text-xs text-slate-300">UPI Orders & VIP</span>
          </Link>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm uppercase tracking-wider font-extrabold text-gold-300">
          Royal Hub
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Link
            href="/leaderboard"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-royal-800/85 hover:bg-royal-700/90 border border-white/10 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <Trophy className="w-7 h-7 text-gold-400" />
            <span className="text-base font-extrabold text-white">Leaderboard</span>
            <span className="text-xs text-slate-300">Global, Weekly & Monthly</span>
          </Link>

          <Link
            href="/profile"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-royal-800/85 hover:bg-royal-700/90 border border-white/10 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <User className="w-7 h-7 text-blue-400" />
            <span className="text-base font-extrabold text-white">My Profile</span>
            <span className="text-xs text-slate-300">Avatar, ID & Stats</span>
          </Link>

          <Link
            href="/history"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-royal-800/85 hover:bg-royal-700/90 border border-white/10 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <History className="w-7 h-7 text-emerald-400" />
            <span className="text-base font-extrabold text-white">Game History</span>
            <span className="text-xs text-slate-300">Completed Match Logs</span>
          </Link>

          <Link
            href="/settings"
            onClick={() => soundManager.play("click")}
            className="rounded-2xl p-4 sm:p-5 bg-royal-800/85 hover:bg-royal-700/90 border border-white/10 flex flex-col items-center text-center gap-2 transition active:scale-95"
          >
            <Settings className="w-7 h-7 text-purple-400" />
            <span className="text-base font-extrabold text-white">Settings</span>
            <span className="text-xs text-slate-300">Audio, Haptics & App</span>
          </Link>
        </div>
      </section>

      {/* Play Computer (AI) Setup Modal */}
      {aiModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-gold-400/40 p-6 space-y-5 shadow-royal">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-rose-400" />
                Play vs Computer AI
              </h3>
              <button
                type="button"
                onClick={() => setAiModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Game Rules Mode
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "classic", label: "Classic", desc: "4 Tokens" },
                  { id: "rush", label: "⚡ Rush", desc: "Fast 2 Tokens" },
                  { id: "magic", label: "✨ Magic", desc: "? Power-Ups" },
                  { id: "team2v2", label: "🤝 2v2", desc: "Team Up" },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setAiVariant(v.id);
                      if (v.id === "team2v2") setBotCount(3);
                    }}
                    className={`py-2 px-2 rounded-xl border text-center transition ${
                      aiVariant === v.id
                        ? "bg-gold-500/20 border-gold-400 text-gold-200"
                        : "bg-royal-800 border-white/10 text-slate-300"
                    }`}
                  >
                    <span className="block text-xs font-extrabold">{v.label}</span>
                    <span className="block text-[10px] text-slate-400">{v.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {aiVariant !== "team2v2" && (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  AI Opponents
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setBotCount(n)}
                      className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                        botCount === n
                          ? "bg-gold-500/20 border-gold-400 text-gold-300"
                          : "bg-royal-800 border-white/10 text-slate-300"
                      }`}
                    >
                      {n + 1} Players
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Difficulty Level
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "easy", label: "Easy", desc: "Casual" },
                  { id: "medium", label: "Medium", desc: "Balanced" },
                  { id: "hard", label: "Hard", desc: "Tactical" },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDifficulty(d.id)}
                    className={`py-2.5 px-2 rounded-xl border text-center transition ${
                      difficulty === d.id
                        ? "bg-rose-500/25 border-rose-400 text-white"
                        : "bg-royal-800 border-white/10 text-slate-300"
                    }`}
                  >
                    <span className="block text-sm font-extrabold">{d.label}</span>
                    <span className="block text-[10px] text-slate-400">{d.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleStartAI}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold active:scale-95 transition"
            >
              {loading ? "Preparing Royal Board..." : "Start Computer Match"}
            </button>
          </div>
        </div>
      )}

      {/* Local Pass-and-Play Setup Modal */}
      {localModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-royal-900 border border-cyan-400/40 p-6 space-y-5 shadow-royal">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-cyan-400" />
                Local Pass & Play
              </h3>
              <button
                type="button"
                onClick={() => setLocalModal(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Game Rules Mode
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: "classic", label: "Classic", desc: "4 Tokens" },
                  { id: "rush", label: "⚡ Rush", desc: "Fast 2 Tokens" },
                  { id: "magic", label: "✨ Magic", desc: "? Power-Ups" },
                  { id: "team2v2", label: "🤝 2v2", desc: "Red+Yel vs Grn+Blu" },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setLocalVariant(v.id);
                      if (v.id === "team2v2") setLocalCount(4);
                    }}
                    className={`py-2 px-1.5 rounded-xl border text-center transition ${
                      localVariant === v.id
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-royal-800 border-white/10 text-slate-300"
                    }`}
                  >
                    <span className="block text-xs font-extrabold">{v.label}</span>
                    <span className="block text-[9px] text-slate-400 truncate">{v.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            {localVariant !== "team2v2" && (
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Number of Players
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setLocalCount(n)}
                      className={`py-2.5 rounded-xl font-bold text-sm border transition ${
                        localCount === n
                          ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                          : "bg-royal-800 border-white/10 text-slate-300"
                      }`}
                    >
                      {n} Players
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Player Names
              </label>
              {Array.from({ length: localCount }).map((_, idx) => (
                <input
                  key={idx}
                  type="text"
                  maxLength={18}
                  value={localNames[idx]}
                  onChange={(e) => {
                    const copy = [...localNames];
                    copy[idx] = e.target.value;
                    setLocalNames(copy);
                  }}
                  placeholder={`Player ${idx + 1}`}
                  className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              ))}
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleStartLocal}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-white font-black text-sm shadow-lg active:scale-95 transition flex items-center justify-center gap-2"
            >
              <Crown className="w-4 h-4" />
              {loading ? "Starting Match..." : "Launch Local Game"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
