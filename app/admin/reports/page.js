import { redirect } from "next/navigation";
import { Flag } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { AdminReportsClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "reports:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const docs = await db
    .collection("reported_players")
    .find({})
    .sort({ createdAt: -1 })
    .limit(60)
    .toArray();

  const reports = docs.map((r) => ({
    id: String(r._id),
    source: r.source || "player",
    reporterUsername: r.reporterUsername,
    reportedUsername: r.reportedUsername || null,
    matchId: r.matchId || null,
    reason: r.reason,
    status: r.status || "open",
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Flag className="w-6 h-6 text-rose-400" />
          Reported Players & Anti-Cheat Alerts
        </h1>
        <p className="text-xs text-slate-400">
          Review player complaints, live moderation flags & automatic suspicious activity detections
        </p>
      </div>
      <AdminReportsClient reports={reports} canManage={hasPermission(admin, "reports:manage")} />
    </div>
  );
}
