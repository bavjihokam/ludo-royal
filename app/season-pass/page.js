import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getSeasonPassStatus } from "@/lib/season-pass-service";
import SeasonPassClient from "@/components/season/SeasonPassClient";

export const dynamic = "force-dynamic";

export default async function SeasonPassPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const data = await getSeasonPassStatus(user.id);

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-4 py-5 pb-24">
      <SeasonPassClient initialData={data} />
    </main>
  );
}
