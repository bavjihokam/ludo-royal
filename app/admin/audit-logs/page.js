import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "audit:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  const db = await getDb();
  const logs = await db
    .collection("admin_audit_logs")
    .find({})
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <FileText className="w-6 h-6 text-gold-400" />
          Immutable Admin Audit Logs ({logs.length})
        </h1>
        <p className="text-xs text-slate-400">
          Every sensitive administrative action is recorded with Admin ID, Role, Timestamp & Reason
        </p>
      </div>

      <div className="rounded-3xl bg-royal-900 border border-white/10 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-royal-950/80 text-slate-400 uppercase">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Admin</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {logs.map((l) => (
              <tr key={String(l._id)}>
                <td className="py-2.5 px-4 text-slate-400 whitespace-nowrap">
                  {l.createdAt ? new Date(l.createdAt).toLocaleString() : "—"}
                </td>
                <td className="py-2.5 px-4">
                  <span className="font-bold text-white">{l.adminUsername}</span>{" "}
                  <span className="text-[10px] font-mono text-gold-300">({l.adminRole})</span>
                </td>
                <td className="py-2.5 px-4 font-mono font-bold text-cyan-300">{l.action}</td>
                <td className="py-2.5 px-4 font-mono text-slate-300">
                  {l.targetType}:{l.targetId}
                </td>
                <td className="py-2.5 px-4 text-slate-300">{l.reason || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
