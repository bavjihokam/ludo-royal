import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { computeRivalHeadToHead } from "@/lib/social-chat-service";
import FriendsClient from "@/components/lobby/FriendsClient";
import LocalizedText from "@/components/common/LocalizedText";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const db = await getDb();

  const [friendships, notifDocs] = await Promise.all([
    db
      .collection("friendships")
      .find({
        $or: [{ requesterId: user.id }, { recipientId: user.id }],
        status: { $in: ["accepted", "pending"] },
      })
      .sort({ updatedAt: -1 })
      .toArray(),
    db
      .collection("notifications")
      .find({ userId: user.id })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray(),
  ]);

  const userIdsToFetch = new Set();
  for (const f of friendships) {
    const other = f.requesterId === user.id ? f.recipientId : f.requesterId;
    if (ObjectId.isValid(other)) userIdsToFetch.add(other);
  }

  const userDocs =
    userIdsToFetch.size > 0
      ? await db
          .collection("users")
          .find({ _id: { $in: Array.from(userIdsToFetch).map((id) => new ObjectId(id)) } })
          .project({ username: 1, playerId: 1, avatar: 1, isOnline: 1 })
          .toArray()
      : [];

  const userMap = new Map(userDocs.map((u) => [String(u._id), u]));

  const friends = [];
  const incomingRequests = [];

  for (const f of friendships) {
    const otherId = f.requesterId === user.id ? f.recipientId : f.requesterId;
    const u = userMap.get(otherId);
    if (!u) continue;

    const item = {
      friendshipId: String(f._id),
      userId: otherId,
      username: u.username,
      playerId: u.playerId,
      avatar: u.avatar || "crown",
      isOnline: Boolean(u.isOnline),
    };

    if (f.status === "accepted") {
      friends.push(item);
    } else if (f.status === "pending" && f.recipientId === user.id) {
      incomingRequests.push(item);
    }
  }

  const rivalStats = await computeRivalHeadToHead(
    user.id,
    friends.map((f) => f.username)
  );

  const notifications = notifDocs.map((n) => ({
    id: String(n._id),
    type: n.type,
    title: n.title,
    body: n.body,
    data: n.data || {},
    read: Boolean(n.read),
    createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
  }));

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-5">
      <div>
        <h1 className="text-2xl font-black text-white">
          <LocalizedText k="friendsPageTitle" />
        </h1>
        <p className="text-xs text-slate-400">
          <LocalizedText k="friendsPageSub" />
        </p>
      </div>

      <FriendsClient
        currentUserId={user.id}
        friends={friends}
        rivalStats={rivalStats}
        incomingRequests={incomingRequests}
        notifications={notifications}
      />
    </main>
  );
}
