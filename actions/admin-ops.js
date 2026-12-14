"use server";

import { revalidatePath } from "next/cache";
import { logAdminAudit, requireAdminPermission } from "@/lib/admin-auth";
import { saveLiveOpsConfig } from "@/lib/live-ops";

export async function saveLiveOpsAction(formData) {
  try {
    const admin = await requireAdminPermission("settings:manage");
    const payload = await saveLiveOpsConfig(
      {
        announcementEnabled: formData.get("announcementEnabled") === "on",
        announcementText: formData.get("announcementText") || "",
        announcementTone: formData.get("announcementTone") || "gold",
        announcementLink: formData.get("announcementLink") || "",
        maintenanceMode: formData.get("maintenanceMode") === "on",
        maintenanceMessage: formData.get("maintenanceMessage") || "",
      },
      admin.username
    );

    await logAdminAudit({
      admin,
      action: "UPDATE_LIVE_OPS",
      targetType: "platform_settings",
      targetId: "live_ops",
      metadata: {
        announcementEnabled: payload.announcementEnabled,
        maintenanceMode: payload.maintenanceMode,
      },
    });

    revalidatePath("/", "layout");
    revalidatePath("/admin/settings");
    return { ok: true, message: "Live Ops saved & applied instantly!" };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
