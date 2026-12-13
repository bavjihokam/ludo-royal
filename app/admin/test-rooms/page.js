import { redirect } from "next/navigation";
import { FlaskConical } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { AdminTestRoomsClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminTestRoomsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "test_rooms:manage")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const docs = await db
    .collection("rooms")
    .find({ isTestRoom: true })
    .sort({ createdAt: -1 })
    .limit(30)
    .toArray();

  const testRooms = docs.map((r) => ({
    roomCode: r.roomCode,
    name: r.name,
    matchId: r.matchId,
    status: r.status,
    maxPlayers: r.maxPlayers,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <FlaskConical className="w-6 h-6 text-amber-400" />
          Custom TEST MODE Rooms
        </h1>
        <p className="text-xs text-slate-400">
          Dedicated QA rooms clearly labeled TEST MODE to all participants — zero leaderboard rankings or rewards
        </p>
      </div>
      <AdminTestRoomsClient testRooms={testRooms} />
    </div>
  );
}
