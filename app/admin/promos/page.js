import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { listAllPromoCodes } from "@/lib/promo-service";
import AdminPromosClient from "@/components/admin/AdminPromosClient";

export const dynamic = "force-dynamic";

export default async function AdminPromosPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "rewards:view")) redirect("/admin/dashboard");

  const promos = await listAllPromoCodes();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-white">Promo & Gift Codes</h1>
        <p className="text-xs text-slate-400">
          Create limited-use Royal Coin codes for YouTube, Instagram & WhatsApp promotions.
        </p>
      </div>
      <AdminPromosClient initialPromos={promos} />
    </div>
  );
}
