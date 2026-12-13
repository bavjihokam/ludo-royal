import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminRootPage() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  redirect("/admin/dashboard");
}
