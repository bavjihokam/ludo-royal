"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Coins,
  Crown,
  Gamepad2,
  Gift,
  History,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Shield,
  ShoppingBag,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import AvatarBadge from "./AvatarBadge";
import NotificationBell from "./NotificationBell";
import { useLang } from "./LanguageProvider";
import { getProfileFrameRing } from "@/lib/cosmetics";
import { logoutAction } from "@/actions/auth";
import { soundManager } from "@/lib/sound";

export default function TopNav({ user }) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, toggleLang, t } = useLang();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Hide player nav inside full-screen game matches, snakes, offline arena & the separate Admin application
  if (
    pathname &&
    (pathname.startsWith("/game/") ||
      pathname.startsWith("/admin") ||
      pathname.startsWith("/offline") ||
      pathname.startsWith("/snakes"))
  ) {
    return null;
  }

  const navLinks = [
    { href: "/", label: t("home"), icon: Crown },
    { href: "/lobby", label: t("lobby"), icon: Gamepad2 },
    { href: "/snakes", label: t("snakes"), icon: Gamepad2 },
    { href: "/watch", label: t("watchLive"), icon: Trophy },
    { href: "/season-pass", label: t("season"), icon: Trophy },
    { href: "/clubs", label: t("clubs"), icon: Shield },
    { href: "/rewards", label: t("rewards"), icon: Gift },
    { href: "/store", label: t("store"), icon: ShoppingBag },
    { href: "/wallet", label: t("wallet"), icon: Coins },
    { href: "/payments", label: t("upi"), icon: Receipt },
    { href: "/leaderboard", label: t("ranks"), icon: Trophy },
    { href: "/friends", label: t("friends"), icon: Users },
    { href: "/history", label: t("history"), icon: History },
    { href: "/guide", label: t("rules"), icon: Shield },
    { href: "/offline", label: t("offline"), icon: Gamepad2 },
    { href: "/profile", label: t("profile"), icon: User },
    { href: "/settings", label: t("settings"), icon: Settings },
  ];
  if (user?.role === "admin") {
    navLinks.push({ href: "/admin/dashboard", label: t("admin"), icon: Shield });
  }

  const bottomTabs = [
    { href: "/", label: t("home"), icon: Crown },
    { href: "/lobby", label: t("play"), icon: Gamepad2 },
    { href: "/rewards", label: t("rewards"), icon: Gift },
    { href: "/store", label: t("store"), icon: ShoppingBag },
    { href: "/profile", label: t("profile"), icon: User },
  ];

  async function handleLogout() {
    soundManager.play("click");
    setLoggingOut(true);
    await logoutAction();
    setMenuOpen(false);
    setLoggingOut(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-30 w-full overflow-hidden bg-royal-950/92 backdrop-blur-lg border-b border-white/10">
        <div className="max-w-6xl w-full mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
          <Link
            href="/"
            onClick={() => soundManager.play("click")}
            className="flex items-center gap-2 group min-w-0 shrink"
          >
            <img
              src="/icons/crown.svg"
              alt="Ludo Royal"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl shadow-gold shrink-0 group-hover:scale-105 transition"
            />
            <div className="leading-tight min-w-0">
              <span className="block font-black tracking-wide text-sm sm:text-lg bg-gradient-to-r from-gold-300 via-gold-400 to-gold-500 bg-clip-text text-transparent truncate">
                LUDO ROYAL
              </span>
              <span className="hidden sm:block text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                {t("brandSub")}
              </span>
            </div>
          </Link>

          {/* Desktop Links */}
          <nav className="hidden xl:flex items-center gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => soundManager.play("click")}
                  className={`px-3 py-2 rounded-xl text-sm font-bold flex items-center gap-1.5 transition ${
                    active
                      ? "bg-gold-500/20 text-gold-300 border border-gold-400/30"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right User Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundManager.play("click");
                toggleLang();
              }}
              className="px-2 h-9 rounded-xl bg-royal-800 hover:bg-royal-700 border border-gold-400/35 text-[11px] font-black text-gold-300 active:scale-95 transition shrink-0"
              title="Switch Hindi / English"
            >
              {lang === "hi" ? "EN" : "हिं"}
            </button>
            <NotificationBell user={user} />
            {user ? (
              <Link
                href="/profile"
                className="flex items-center gap-1.5 bg-royal-800/90 hover:bg-royal-700 border border-white/10 rounded-full p-1 sm:pl-1.5 sm:pr-3 transition max-w-[120px] sm:max-w-[190px]"
              >
                <AvatarBadge
                  avatar={user.avatar}
                  size="xs"
                  online={true}
                  ringClass={getProfileFrameRing(user.equipped?.profileFrame, user.isVip)}
                />
                <div className="leading-tight text-left min-w-0 pr-1.5 sm:pr-0">
                  <p className="text-xs font-bold text-white max-w-[60px] sm:max-w-[115px] truncate">
                    {user.username}
                  </p>
                  <p className="hidden sm:block text-[10px] text-gold-300 font-mono truncate">
                    {user.playerId}
                  </p>
                </div>
              </Link>
            ) : (
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs sm:text-sm shadow-gold active:scale-95 transition whitespace-nowrap"
              >
                {t("signIn")}
              </Link>
            )}

            {user && (
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-300 hover:text-red-300 hover:bg-red-500/10 border border-white/10 transition"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
                <span>{t("logout")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="xl:hidden w-10 h-10 rounded-xl bg-royal-800 border border-white/15 flex items-center justify-center text-slate-100 active:scale-95 transition shrink-0"
              aria-label="Toggle Menu"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Full Drawer */}
        {menuOpen && (
          <div className="xl:hidden border-t border-white/10 bg-royal-900/98 px-4 py-4 space-y-3 shadow-royal max-h-[80dvh] overflow-y-auto">
            {user && (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-royal-800/80 border border-white/10">
                <div className="flex items-center gap-3">
                  <AvatarBadge avatar={user.avatar} size="sm" online={true} />
                  <div>
                    <p className="text-base font-bold text-white">{user.username}</p>
                    <p className="text-xs text-gold-300 font-mono">
                      {user.playerId} {user.isGuest ? "• Guest" : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="px-3.5 py-2.5 rounded-xl bg-red-500/20 text-red-200 text-xs font-extrabold flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  {t("logout")}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => {
                      soundManager.play("click");
                      setMenuOpen(false);
                    }}
                    className={`px-4 py-3.5 rounded-2xl text-sm font-bold flex items-center gap-2.5 transition ${
                      active
                        ? "bg-gold-500/20 text-gold-300 border border-gold-400/35"
                        : "bg-royal-800/70 text-slate-100 border border-white/10"
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Native-Style Mobile Bottom Navigation Bar */}
      <nav
        className="xl:hidden fixed bottom-0 left-0 right-0 w-full max-w-full overflow-hidden z-30 bg-royal-950/95 backdrop-blur-lg border-t border-white/15 px-1.5 py-1.5 grid grid-cols-5 gap-1"
        style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom, 0px))" }}
        aria-label="Mobile Navigation"
      >
        {bottomTabs.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => soundManager.play("click")}
              className={`min-w-0 flex flex-col items-center justify-center gap-1 py-2 rounded-xl transition active:scale-95 ${
                active ? "bg-gold-500/20 text-gold-300" : "text-slate-300 hover:text-white"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[11px] font-bold leading-none truncate max-w-full">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
