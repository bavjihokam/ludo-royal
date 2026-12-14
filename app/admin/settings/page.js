import { redirect } from "next/navigation";
import { Settings } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";
import { getLiveOpsConfig } from "@/lib/live-ops";
import { AdminSettingsClient } from "@/components/admin/AdminActionForms";
import AdminLiveOpsForm from "@/components/admin/AdminLiveOpsForm";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "settings:manage") && !hasPermission(admin, "notifications:send")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  await ensureDefaultPlatformData();
  const db = await getDb();
  const [docRaw, liveOps] = await Promise.all([
    db.collection("platform_settings").findOne({ key: "global" }),
    getLiveOpsConfig(),
  ]);
  const doc = docRaw || {};

  const settings = {
    maintenanceMode: Boolean(doc.maintenanceMode),
    maintenanceMessage: doc.maintenanceMessage || "",
    announcementBanner: doc.announcementBanner || "",
    paymentProvider: doc.paymentProvider || "upi_sandbox",
    upiVpa: doc.upiVpa || "ludoroyal@upi",
    upiMerchantName: doc.upiMerchantName || "Ludo Royal Store",
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-purple-400" />
          Platform Settings & Broadcast Notifications
        </h1>
        <p className="text-xs text-slate-400">
          Configure UPI payment gateway provider, maintenance notices & system announcements
        </p>
      </div>
      <AdminLiveOpsForm initialOps={liveOps} />
      <AdminSettingsClient settings={settings} />
    </div>
  );
}
