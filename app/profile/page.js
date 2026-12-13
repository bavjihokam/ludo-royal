import { redirect } from "next/navigation";
import { Award, Flame, Swords, Trophy } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import ProfileEditor from "@/components/profile/ProfileEditor";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const statsCards = [
    { label: "Total Wins", value: user.stats.wins, icon: Trophy, color: "text-gold-400" },
    { label: "Matches Played", value: user.stats.matches, icon: Flame, color: "text-blue-400" },
    { label: "Win Rate", value: `${user.stats.winRate}%`, icon: Award, color: "text-emerald-400" },
    { label: "Captures", value: user.stats.captures, icon: Swords, color: "text-rose-400" },
  ];

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white">My Royal Profile</h1>
        <p className="text-xs text-slate-400">Manage your player identity, avatar & career stats</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {statsCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="rounded-2xl bg-royal-900 border border-white/10 p-4 text-center space-y-1"
            >
              <Icon className={`w-5 h-5 mx-auto ${c.color}`} />
              <p className="text-xl font-black text-white">{c.value}</p>
              <p className="text-[11px] text-slate-400">{c.label}</p>
            </div>
          );
        })}
      </div>

      <ProfileEditor user={user} />
    </main>
  );
}
