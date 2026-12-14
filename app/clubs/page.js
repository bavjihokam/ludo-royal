import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getUserClub, listTopClubs } from "@/lib/club-service";
import ClubsClient from "@/components/clubs/ClubsClient";

export const dynamic = "force-dynamic";

export default async function ClubsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [myClub, topClubs] = await Promise.all([getUserClub(user.id), listTopClubs(25)]);

  return (
    <main className="max-w-4xl mx-auto px-3.5 sm:px-4 py-5 pb-24">
      <ClubsClient currentUser={user} initialMyClub={myClub} initialTopClubs={topClubs} />
    </main>
  );
}
