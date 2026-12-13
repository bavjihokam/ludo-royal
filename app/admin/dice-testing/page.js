import { redirect } from "next/navigation";
import { Dices } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import TestDiceClient from "@/components/admin/TestDiceClient";

export const dynamic = "force-dynamic";

export default async function AdminDiceTestingPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "dice_testing:manage")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const [matchDocs, logDocs] = await Promise.all([
    db.collection("matches").find({ isTestRoom: true }).sort({ updatedAt: -1 }).limit(20).toArray(),
    db.collection("dice_audit_logs").find({ isTestRoom: true }).sort({ createdAt: -1 }).limit(50).toArray(),
  ]);

  const testMatches = matchDocs.map((m) => ({
    matchId: m.matchId,
    roomCode: m.roomCode,
    status: m.status,
    gameState: m.gameState,
  }));

  const testDiceLogs = logDocs.map((l) => ({
    id: String(l._id),
    matchId: l.matchId,
    username: l.username,
    diceValue: l.diceValue,
    rngSource: l.rngSource,
    setByAdminUsername: l.setByAdminUsername || null,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Dices className="w-6 h-6 text-amber-400" />
          Test Dice Control Module
        </h1>
        <p className="text-xs text-slate-400">
          Set deterministic 1–6 test dice inside designated TEST MODE rooms only (with explicit confirmation & audit trail)
        </p>
      </div>
      <TestDiceClient testMatches={testMatches} testDiceLogs={testDiceLogs} />
    </div>
  );
}
