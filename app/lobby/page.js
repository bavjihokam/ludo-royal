import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import LobbyClient from "@/components/lobby/LobbyClient";
import GlobalChatPanel from "@/components/social/GlobalChatPanel";

export const dynamic = "force-dynamic";

async function getAcceptedFriends(userId) {
  try {
    const db = await getDb();
    const links = await db
      .collection("friendships")
      .find({
        status: "accepted",
        $or: [{ requesterId: userId }, { recipientId: userId }],
      })
      .toArray();

    const otherIds = links
      .map((l) => (l.requesterId === userId ? l.recipientId : l.requesterId))
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));

    if (otherIds.length === 0) return [];

    const users = await db
      .collection("users")
      .find({ _id: { $in: otherIds } })
      .project({ username: 1, playerId: 1, avatar: 1, isOnline: 1 })
      .toArray();

    return users.map((u) => ({
      userId: String(u._id),
      username: u.username,
      playerId: u.playerId,
      avatar: u.avatar || "crown",
      isOnline: Boolean(u.isOnline),
    }));
  } catch {
    return [];
  }
}

export default async function LobbyPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const friends = await getAcceptedFriends(user.id);

  return (
    <main className="max-w-5xl mx-auto px-4 py-6">
      <Suspense
        fallback={
          <div className="p-10 text-center text-sm text-gold-300">Connecting to Lobby...</div>
        }
      >
        <LobbyClient user={user} friends={friends} />
      </Suspense>
      <div className="mt-6">
        <GlobalChatPanel currentUser={user} />
      </div>
    </main>
  );
}
