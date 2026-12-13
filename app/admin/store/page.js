import { redirect } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { getCurrentAdmin } from "@/lib/admin-auth";
import { hasPermission } from "@/lib/admin-rbac";
import { getDb } from "@/lib/mongodb";
import { ensureDefaultPlatformData } from "@/lib/seed-defaults";
import { AdminStoreClient } from "@/components/admin/AdminActionForms";

export const dynamic = "force-dynamic";

export default async function AdminStorePage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  if (!hasPermission(admin, "store:view")) {
    return (
      <div className="rounded-3xl bg-royal-900 border border-red-500/40 p-8 text-center">
        <h1 className="text-lg font-black text-red-300">Access Denied</h1>
      </div>
    );
  }

  await ensureDefaultPlatformData();
  const db = await getDb();
  const docs = await db.collection("store_products").find({}).sort({ createdAt: -1 }).toArray();
  const products = docs.map((p) => ({
    productId: p.productId,
    name: p.name,
    category: p.category,
    priceInr: p.priceInr,
    active: p.active !== false,
    previewData: p.previewData || {},
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white flex items-center gap-2">
          <ShoppingBag className="w-6 h-6 text-purple-400" />
          Premium Store Product Catalog
        </h1>
        <p className="text-xs text-slate-400">
          Manage cosmetic skins, themes, frames, avatars, animations & VIP subscription plans
        </p>
      </div>
      <AdminStoreClient products={products} canManage={hasPermission(admin, "store:manage")} />
    </div>
  );
}
