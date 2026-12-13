import { redirect } from "next/navigation";
import { Shield } from "lucide-react";
import { getCurrentAdmin, sanitizeAdmin } from "@/lib/admin-auth";
import { ADMIN_ROLE_DEFS, hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { AdminRolesClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "roles:manage")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
        <p className="text-xs text-slate-400 mt-1">
          Only SUPER_ADMIN can manage Admin accounts and RBAC roles.
        </p>
      </div>
    );
  }

  const db = await getDb();
  const docs = await db.collection("admin_users").find({}).sort({ createdAt: -1 }).toArray();
  const admins = docs.map(sanitizeAdmin);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Shield className="w-6 h-6 text-gold-400" />
          Admin Roles & Access Control (RBAC)
        </h1>
        <p className="text-xs text-slate-400">
          Enforce server-side role separation: SUPER_ADMIN, GAME_ADMIN, SUPPORT_ADMIN, PAYMENT_ADMIN & TEST_ADMIN
        </p>
      </div>

      {/* Role Permissions Reference Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Object.values(ADMIN_ROLE_DEFS).map((r) => (
          <div key={r.roleKey} className="rounded-2xl bg-royal-900 border border-white/10 p-4 space-y-1.5">
            <p className="text-xs font-black text-gold-300">{r.roleKey}</p>
            <p className="text-xs text-slate-300">{r.description}</p>
            <p className="text-[10px] font-mono text-slate-500">
              {r.permissions.length} server permissions
            </p>
          </div>
        ))}
      </div>

      <AdminRolesClient admins={admins} currentAdminId={admin.id} />
    </div>
  );
}
