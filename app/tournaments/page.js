import { redirect } from "next/navigation";
import { Trophy } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getOrCreateGameWallet } from "@/lib/wallet-service";
import { listTournaments } from "@/lib/tournament-service";
import TournamentsClient from "@/components/tournaments/TournamentsClient";

export const dynamic = "force-dynamic";

export default async function TournamentsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [tournaments, wallet] = await Promise.all([
    listTournaments(),
    getOrCreateGameWallet(user.id),
  ]);

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Trophy className="w-6 h-6 text-gold-400" />
          Royal Knockout Tournaments
        </h1>
        <p className="text-xs text-slate-400">
          Compete in 4-Player & 8-Player knockout brackets for Demo Coin prize pools & Champion badges
        </p>
      </div>
      <TournamentsClient
        initialTournaments={tournaments}
        currentUser={user}
        walletBalance={wallet.balance}
      />
    </main>
  );
}
