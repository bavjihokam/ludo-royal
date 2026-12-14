"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Crown, LogOut, MessageSquare, Plus, Send, Shield, Trash2, Trophy, Users } from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import {
  createClubAction,
  deleteClubMessageAction,
  joinClubAction,
  leaveClubAction,
  postClubMessageAction,
  refreshMyClubAction,
} from "@/actions/clubs";
import { soundManager } from "@/lib/sound";
import { useLang } from "@/components/common/LanguageProvider";

const CLUB_EMBLEMS = ["👑", "🦁", "🐉", "⚔️", "🔥", "🦅", "💎", "🛡️"];

export default function ClubsClient({ currentUser, initialMyClub, initialTopClubs }) {
  const router = useRouter();
  const { t } = useLang();
  const [myClub, setMyClub] = useState(initialMyClub);
  const [tab, setTab] = useState(initialMyClub ? "my" : "leaderboard");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [emblem, setEmblem] = useState("👑");
  const [description, setDescription] = useState("");
  const [chatText, setChatText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState({ ok: true, text: "" });

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setNotice({ ok: true, text: "" });
    const res = await createClubAction({ name, tag, emblem, description });
    setBusy(false);
    if (res.ok) {
      soundManager.play("win");
      setCreateOpen(false);
      const fresh = await refreshMyClubAction();
      if (fresh.ok) setMyClub(fresh.club);
      setTab("my");
      setNotice({ ok: true, text: "👑 Royal Club created!" });
      router.refresh();
    } else {
      setNotice({ ok: false, text: res.error || "Could not create club." });
    }
  }

  async function handleJoin(clubId) {
    setBusy(true);
    const res = await joinClubAction(clubId);
    setBusy(false);
    if (res.ok) {
      soundManager.play("win");
      const fresh = await refreshMyClubAction();
      if (fresh.ok) setMyClub(fresh.club);
      setTab("my");
      setNotice({ ok: true, text: "Joined club!" });
      router.refresh();
    } else {
      setNotice({ ok: false, text: res.error || "Could not join." });
    }
  }

  async function handleLeave() {
    if (!window.confirm("Leave your Royal Club?")) return;
    setBusy(true);
    const res = await leaveClubAction();
    setBusy(false);
    if (res.ok) {
      setMyClub(null);
      setTab("leaderboard");
      setNotice({ ok: true, text: res.disbanded ? "Club disbanded." : "Left club." });
      router.refresh();
    } else {
      setNotice({ ok: false, text: res.error || "Failed to leave." });
    }
  }

  async function handleSendChat(e) {
    e.preventDefault();
    if (!myClub || !chatText.trim()) return;
    setBusy(true);
    const res = await postClubMessageAction(myClub.clubId, chatText);
    setBusy(false);
    if (res.ok) {
      setChatText("");
      const fresh = await refreshMyClubAction();
      if (fresh.ok) setMyClub(fresh.club);
    } else {
      setNotice({ ok: false, text: res.error || "Message failed." });
    }
  }

  async function handleDeleteMsg(id) {
    const res = await deleteClubMessageAction(id);
    if (res.ok) {
      const fresh = await refreshMyClubAction();
      if (fresh.ok) setMyClub(fresh.club);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-gold-500/20 text-gold-300">
            <Shield className="w-3.5 h-3.5" /> Royal Clubs & Clans
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1.5">{t("clubsTitle")}</h1>
          <p className="text-xs text-slate-300">
            Team up, chat with clubmates, and win matches to climb the Club Leaderboard!
          </p>
        </div>

        {!myClub && (
          <button
            type="button"
            onClick={() => setCreateOpen((o) => !o)}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-xs shadow-gold flex items-center gap-1.5 active:scale-95 transition"
          >
            <Plus className="w-4 h-4" /> {t("createClub")}
          </button>
        )}
      </div>

      {notice.text && (
        <div
          className={`rounded-2xl px-4 py-2.5 text-xs font-bold border ${
            notice.ok
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
              : "bg-red-500/15 border-red-400/40 text-red-200"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Create Club Form */}
      {createOpen && !myClub && (
        <form
          onSubmit={handleCreate}
          className="rounded-3xl bg-royal-900 border border-gold-400/40 p-5 space-y-3 shadow-royal"
        >
          <h2 className="text-base font-black text-gold-300">Create Your Royal Club</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              minLength={3}
              maxLength={26}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Club Name (e.g. Royal Tigers)"
              className="rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white"
            />
            <input
              required
              minLength={2}
              maxLength={5}
              value={tag}
              onChange={(e) => setTag(e.target.value.toUpperCase())}
              placeholder="Tag (e.g. RTGR)"
              className="rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm font-mono uppercase text-white"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {CLUB_EMBLEMS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmblem(em)}
                className={`w-10 h-10 rounded-xl text-xl border transition ${
                  emblem === em
                    ? "bg-gold-500/25 border-gold-400 scale-105"
                    : "bg-royal-950 border-white/10"
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={120}
            placeholder="Club motto / description"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl bg-royal-800 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2 rounded-xl bg-gold-500 text-royal-950 text-xs font-black"
            >
              {busy ? "Creating..." : "Create Free Club"}
            </button>
          </div>
        </form>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTab("my")}
          className={`py-2.5 rounded-2xl border text-xs font-black flex items-center justify-center gap-1.5 ${
            tab === "my"
              ? "bg-gold-500/20 border-gold-400 text-gold-300"
              : "bg-royal-900 border-white/10 text-slate-300"
          }`}
        >
          <Users className="w-4 h-4" /> {t("myClub")}
        </button>
        <button
          type="button"
          onClick={() => setTab("leaderboard")}
          className={`py-2.5 rounded-2xl border text-xs font-black flex items-center justify-center gap-1.5 ${
            tab === "leaderboard"
              ? "bg-gold-500/20 border-gold-400 text-gold-300"
              : "bg-royal-900 border-white/10 text-slate-300"
          }`}
        >
          <Trophy className="w-4 h-4" /> {t("clubLeaderboard")} ({initialTopClubs.length})
        </button>
      </div>

      {/* MY CLUB VIEW */}
      {tab === "my" && (
        myClub ? (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-royal-800 to-royal-900 border border-gold-400/35 p-5 space-y-3 shadow-royal">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-gold-500/20 border border-gold-400/50 text-3xl flex items-center justify-center">
                    {myClub.emblem}
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                      {myClub.name}
                      <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-gold-500/20 text-gold-300">
                        [{myClub.tag}]
                      </span>
                    </h2>
                    <p className="text-xs text-slate-300">{myClub.description}</p>
                    <p className="text-xs text-gold-300 font-bold mt-1">
                      🏆 {myClub.totalTrophies} Trophies • 👥 {myClub.memberCount}/{myClub.maxMembers} Members
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLeave}
                  className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs font-extrabold flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Leave
                </button>
              </div>
            </div>

            {/* Club Chat */}
            <div className="rounded-3xl bg-royal-900/90 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-gold-300" /> Club Chat
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    const fresh = await refreshMyClubAction();
                    if (fresh.ok) setMyClub(fresh.club);
                  }}
                  className="text-[11px] font-bold text-gold-300 hover:underline"
                >
                  Refresh
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {myClub.messages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No messages yet — say hi to your clubmates!
                  </p>
                ) : (
                  myClub.messages.map((m) => {
                    const canDel = m.userId === currentUser.id || myClub.leaderId === currentUser.id;
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-royal-950/80 border border-white/5 px-3 py-2 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-[11px] font-black text-gold-300">{m.username}</span>
                          <p className="text-xs text-slate-100 break-words">{m.text}</p>
                        </div>
                        {canDel && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMsg(m.id)}
                            className="text-slate-500 hover:text-red-400 p-1 shrink-0"
                            title="Delete message"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              <form onSubmit={handleSendChat} className="flex gap-2">
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={240}
                  placeholder="Write a message to your club..."
                  className="flex-1 min-w-0 rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white"
                />
                <button
                  type="submit"
                  disabled={busy || !chatText.trim()}
                  className="px-4 py-2.5 rounded-xl bg-gold-500 text-royal-950 font-black text-xs flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </div>

            {/* Members List */}
            <div className="rounded-3xl bg-royal-900/90 border border-white/10 p-4 space-y-2.5">
              <h3 className="text-sm font-black text-white">Club Members ({myClub.memberCount})</h3>
              <div className="grid sm:grid-cols-2 gap-2">
                {myClub.members.map((m) => (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-royal-950/75 border border-white/5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarBadge avatar={m.avatar} size="xs" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate flex items-center gap-1">
                          {m.username}
                          {m.role === "leader" && <Crown className="w-3.5 h-3.5 text-gold-400 shrink-0" />}
                        </p>
                        <p className="text-[10px] text-slate-400 uppercase font-bold">{m.role}</p>
                      </div>
                    </div>
                    <span className="text-xs font-black text-gold-300">🏆 {m.trophies}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl bg-royal-900/80 border border-white/10 p-8 text-center space-y-3">
            <p className="text-base font-black text-white">You haven&apos;t joined a Club yet!</p>
            <p className="text-xs text-slate-300">
              Join a top Royal Club from the leaderboard or create your own for free.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-5 py-2.5 rounded-xl bg-gold-500 text-royal-950 font-black text-xs"
            >
              + Create My Club
            </button>
          </div>
        )
      )}

      {/* LEADERBOARD VIEW */}
      {tab === "leaderboard" && (
        <div className="space-y-2.5">
          {initialTopClubs.length === 0 ? (
            <div className="rounded-2xl bg-royal-900/80 border border-white/10 p-6 text-center text-xs text-slate-400">
              No clubs yet — be the first to create a Royal Club!
            </div>
          ) : (
            initialTopClubs.map((c) => (
              <div
                key={c.clubId}
                className="rounded-2xl bg-royal-900/90 border border-white/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-center font-black text-gold-300 text-sm">#{c.rank}</span>
                  <div className="w-11 h-11 rounded-xl bg-royal-950 border border-gold-400/30 text-2xl flex items-center justify-center shrink-0">
                    {c.emblem}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">
                      {c.name} <span className="text-xs font-mono text-gold-300">[{c.tag}]</span>
                    </p>
                    <p className="text-[11px] text-slate-300 truncate">
                      Leader: {c.leaderUsername} • 👥 {c.memberCount}/{c.maxMembers}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-black text-gold-300">🏆 {c.totalTrophies}</span>
                  {!myClub && c.memberCount < c.maxMembers && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJoin(c.clubId)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500 text-royal-950 font-black text-xs active:scale-95 transition"
                    >
                      Join
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
