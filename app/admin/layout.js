import { getCurrentAdmin } from "@/lib/admin-auth";
import AdminShell from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }) {
  const admin = await getCurrentAdmin();
  return <AdminShell admin={admin}>{children}</AdminShell>;
}
