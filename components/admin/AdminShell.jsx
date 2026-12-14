"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  Dices,
  Eye,
  FileText,
  Flag,
  FlaskConical,
  Gamepad2,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Settings,
  Shield,
  ShoppingBag,
  Ticket,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { adminLogoutAction } from "@/actions/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";

const NAV_ITEMS = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard:view" },
  { href: "/admin/matches/live", label: "Live Spectator", icon: Eye, perm: "matches:watch" },
  { href: "/admin/matches", label: "All Matches", icon: Gamepad2, perm: "matches:view" },
  { href: "/admin/tournaments", label: "Tournaments", icon: Trophy, perm: "matches:moderate" },
  { href: "/admin/test-rooms", label: "Test Rooms", icon: FlaskConical, perm: "test_rooms:manage" },
  { href: "/admin/dice-testing", label: "Dice Testing", icon: Dices, perm: "dice_testing:manage" },
  { href: "/admin/users", label: "Users", icon: Users, perm: "users:view" },
  { href: "/admin/payments", label: "UPI Payments", icon: Receipt, perm: "payments:view" },
  { href: "/admin/rewards", label: "Rewards", icon: Gift, perm: "rewards:view" },
  { href: "/admin/promos", label: "Promo Codes", icon: Ticket, perm: "rewards:view" },
  { href: "/admin/store", label: "Store Catalog", icon: ShoppingBag, perm: "store:view" },
  { href: "/admin/reports", label: "Reports", icon: Flag, perm: "reports:view" },
  { href: "/admin/roles", label: "Admin Roles", icon: Shield, perm: "roles:manage" },
  { href: "/admin/settings", label: "Settings", icon: Settings, perm: "settings:manage" },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: FileText, perm: "audit:view" },
];

export default function AdminShell({ admin, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  if (!admin) {
    return <>{children}</>;
  }

  const allowedNav = NAV_ITEMS.filter((item) => hasPermission(admin, item.perm));

  async function handleLogout() {
    await adminLogoutAction();
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#060914] text-slate-100 flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-royal-950/95 border-b border-white/10 flex items-center justify-between">
        <Link href="/admin/dashboard" className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-gold-400" />
          <span className="font-black text-sm tracking-wide text-gold-300">
            LUDO ROYAL ADMIN
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="p-2 rounded-xl bg-royal-800 border border-white/10"
          aria-label="Toggle Admin Menu"
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          open ? "block" : "hidden"
        } lg:block w-full lg:w-64 shrink-0 bg-royal-950 border-r border-white/10 p-4 flex flex-col justify-between`}
      >
        <div className="space-y-4">
          <Link href="/admin/dashboard" className="hidden lg:flex items-center gap-2.5 px-2 py-1">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-gold-400 to-amber-600 flex items-center justify-center text-royal-950 font-black">
              <Shield className="w-5 h-5" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm font-black text-gold-300">LUDO ROYAL</span>
              <span className="block text-[10px] uppercase tracking-widest text-slate-400">
                Super Admin Console
              </span>
            </div>
          </Link>

          <div className="rounded-2xl bg-royal-900 border border-gold-400/25 p-3 space-y-1">
            <p className="text-xs font-black text-white truncate">{admin.username}</p>
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-300">
              <Activity className="w-3 h-3" />
              {admin.roleKey}
            </span>
          </div>

          <nav className="space-y-1">
            {allowedNav.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/admin/matches" && pathname?.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold transition ${
                    active
                      ? "bg-gold-500/20 text-gold-300 border border-gold-400/35"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 mt-4 border-t border-white/10 space-y-2">
          <Link
            href="/"
            className="block text-center py-2 rounded-xl bg-royal-900 border border-white/10 text-xs font-bold text-slate-300 hover:text-white"
          >
            ← Open Player App
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-extrabold flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            Admin Logout
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-7xl mx-auto w-full">{children}</main>
    </div>
  );
}
