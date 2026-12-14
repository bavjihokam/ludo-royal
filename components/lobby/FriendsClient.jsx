"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  MessageCircle,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import FriendDmDrawer from "@/components/social/FriendDmDrawer";
import {
  markNotificationsReadAction,
  removeFriendAction,
  respondFriendRequestAction,
  searchPlayersAction,
  sendFriendRequestAction,
} from "@/actions/friends";
import { soundManager } from "@/lib/sound";

export default function FriendsClient({
  currentUserId = "",
  friends = [],
  rivalStats = {},
  incomingRequests = [],
  notifications = [],
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [msg, setMsg] = useState("");
  const [dmFriend, setDmFriend] = useState(null);

  async function handleSearch(e) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setMsg("");
    const res = await searchPlayersAction(query);
    setSearching(false);
    if (res.ok) {
      setResults(res.players || []);
      if ((res.players || []).length === 0) setMsg("No players found matching that name or ID.");
    } else {
      setMsg(res.error || "Search failed.");
    }
  }

  async function handleSendRequest(targetUserId) {
    soundManager.play("click");
    const res = await sendFriendRequestAction(targetUserId);
    setMsg(res.ok ? "Friend request sent!" : res.error || "Failed to send request.");
    router.refresh();
  }

  async function handleRespond(friendshipId, decision) {
    soundManager.play("click");
    await respondFriendRequestAction(friendshipId, decision);
    router.refresh();
  }

  async function handleRemove(friendshipId) {
    soundManager.play("click");
    await removeFriendAction(friendshipId);
    router.refresh();
  }

  async function handleMarkRead() {
    await markNotificationsReadAction();
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Player Search */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4 shadow-royal">
        <h2 className="text-base font-black text-white flex items-center gap-2">
          <Search className="w-4 h-4 text-gold-400" />
          Find Players by Username or Player ID
        </h2>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search username or LR-XXXXXX..."
            className="flex-1 rounded-xl bg-royal-950 border border-white/15 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-gold-400"
          />
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-extrabold text-sm shrink-0"
          >
            {searching ? "..." : "Search"}
          </button>
        </form>

        {msg && <p className="text-xs text-gold-300 font-semibold">{msg}</p>}

        {results.length > 0 && (
          <div className="space-y-2">
            {results.map((p) => (
              <div
                key={p.userId}
                className="rounded-2xl bg-royal-800/80 border border-white/10 p-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarBadge avatar={p.avatar} size="sm" online={p.isOnline} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{p.username}</p>
                    <p className="text-xs text-slate-400 font-mono">
                      {p.playerId} • {p.wins}W / {p.matches}M
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSendRequest(p.userId)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 text-royal-950 font-extrabold text-xs flex items-center gap-1 shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <section className="rounded-3xl bg-royal-900 border border-gold-400/30 p-5 space-y-3">
          <h2 className="text-base font-black text-gold-300">
            Pending Friend Requests ({incomingRequests.length})
          </h2>
          {incomingRequests.map((req) => (
            <div
              key={req.friendshipId}
              className="rounded-2xl bg-royal-800/80 border border-white/10 p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <AvatarBadge avatar={req.avatar} size="sm" online={req.isOnline} />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{req.username}</p>
                  <p className="text-xs text-slate-400 font-mono">{req.playerId}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRespond(req.friendshipId, "accepted")}
                  className="p-2 rounded-xl bg-emerald-500 text-royal-950 font-bold"
                  title="Accept"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRespond(req.friendshipId, "rejected")}
                  className="p-2 rounded-xl bg-red-500/20 text-red-300 font-bold"
                  title="Reject"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Friends List */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            My Friends ({friends.length})
          </h2>
          <Link
            href="/lobby?tab=private"
            className="text-xs font-bold text-gold-300 hover:underline"
          >
            Create Room to Invite →
          </Link>
        </div>

        {friends.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6 bg-royal-950/60 rounded-2xl">
            No friends added yet. Search for players above to build your Royal squad!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {friends.map((f) => (
              <div
                key={f.friendshipId}
                className="rounded-2xl bg-royal-800/75 border border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarBadge avatar={f.avatar} size="sm" online={f.isOnline} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">{f.username}</p>
                    <p className="text-xs text-slate-400">
                      {f.isOnline ? "🟢 Online" : "⚫ Offline"} • {f.playerId}
                    </p>
                    {rivalStats[f.username]?.matches > 0 && (
                      <p className="text-[11px] font-black text-amber-300 mt-0.5">
                        ⚔️ Rival: {rivalStats[f.username].wins}W – {rivalStats[f.username].losses}L
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDmFriend({ id: f.userId, username: f.username, playerId: f.playerId })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold flex items-center gap-1"
                    title="Direct Message"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> Chat
                  </button>
                  <Link
                    href="/lobby?tab=private"
                    className="px-2.5 py-1.5 rounded-lg bg-gold-500/20 text-gold-300 text-xs font-bold"
                  >
                    Invite
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleRemove(f.friendshipId)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-300"
                    title="Remove friend"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Notifications & Room Invites */}
      <section className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-400" />
            Notifications & Room Invites
          </h2>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={handleMarkRead}
              className="text-xs font-bold text-slate-400 hover:text-white"
            >
              Mark all read
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-4">No notifications yet.</p>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                  n.read
                    ? "bg-royal-950/60 border-white/5"
                    : "bg-blue-500/10 border-blue-400/30"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">{n.title}</p>
                  <p className="text-xs text-slate-300">{n.body}</p>
                </div>
                {n.type === "room_invite" && n.data?.roomCode && (
                  <Link
                    href={`/lobby?tab=private&code=${n.data.roomCode}`}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-royal-950 font-extrabold text-xs shrink-0"
                  >
                    Join {n.data.roomCode}
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      {dmFriend && (
        <FriendDmDrawer
          friend={dmFriend}
          currentUserId={currentUserId}
          onClose={() => setDmFriend(null)}
        />
      )}
    </div>
  );
}
