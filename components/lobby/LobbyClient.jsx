"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { io } from "socket.io-client";
import {
  Bot,
  Check,
  Copy,
  Crown,
  Globe,
  KeyRound,
  Play,
  Share2,
  Trash2,
  UserMinus,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import LiveCommsPanel from "@/components/comms/LiveCommsPanel";
import { COLOR_THEMES } from "@/lib/game-rules";
import { soundManager } from "@/lib/sound";
import { deleteHostedRoomAction } from "@/actions/delete-actions";
import {
  addBotToRoomAction,
  createRoomAction,
  inviteFriendToRoomAction,
  joinRoomAction,
  leaveRoomAction,
  listPublicRoomsAction,
  quickMatchServerlessAction,
  startRoomMatchAction,
  syncRoomAction,
} from "@/actions/online-fallback";

export default function LobbyClient({ user, friends = [] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") || "online";
  const joinCodeParam = searchParams.get("code") || "";

  const [tab, setTab] = useState(["online", "quick", "private"].includes(initialTab) ? initialTab : "online");
  const [connected, setConnected] = useState(false);
  const [publicRooms, setPublicRooms] = useState([]);
  const [queues, setQueues] = useState({ quick: 0, online2: 0, online4: 0 });
  const [searchingQueue, setSearchingQueue] = useState(null);
  const [activeRoom, setActiveRoom] = useState(null);
  const [roomCodeInput, setRoomCodeInput] = useState(joinCodeParam.toUpperCase());
  const [createMaxPlayers, setCreateMaxPlayers] = useState(4);
  const [createVariant, setCreateVariant] = useState("classic");
  const [createRoomName, setCreateRoomName] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [liveInvite, setLiveInvite] = useState(null);

  const socketRef = useRef(null);
  const [cloudSync, setCloudSync] = useState(false);

  useEffect(() => {
    const isVercelHost =
      typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app");

    if (isVercelHost) {
      setConnected(false);
      setCloudSync(true);
      listPublicRoomsAction().then((list) => {
        if (list?.ok) setPublicRooms(list.rooms || []);
      });
      if (joinCodeParam) {
        joinRoomAction(joinCodeParam).then((jr) => {
          if (jr?.ok && jr.room) {
            setActiveRoom(jr.room);
            setTab("private");
          }
        });
      }
      return;
    }

    const socket = io({
      path: "/socket.io",
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 3,
      timeout: 3500,
    });
    socketRef.current = socket;

    const fallbackTimer = setTimeout(async () => {
      if (!socket.connected) {
        setCloudSync(true);
        const list = await listPublicRoomsAction();
        if (list?.ok) setPublicRooms(list.rooms || []);
        if (joinCodeParam) {
          const jr = await joinRoomAction(joinCodeParam);
          if (jr?.ok && jr.room) {
            setActiveRoom(jr.room);
            setTab("private");
          }
        }
      }
    }, 2200);

    socket.on("connect", () => {
      clearTimeout(fallbackTimer);
      setConnected(true);
      setCloudSync(false);
      setErrorMsg("");
      socket.emit("lobby:subscribe", (res) => {
        if (res?.ok) {
          setPublicRooms(res.rooms || []);
          setQueues(res.queues || { quick: 0, online2: 0, online4: 0 });
        }
      });

      if (joinCodeParam) {
        socket.emit("room:join", { roomCode: joinCodeParam.toUpperCase() }, (res) => {
          if (res?.ok && res.room) {
            setActiveRoom(res.room);
            setTab("private");
          }
        });
      }
    });

    socket.on("connect_error", () => {
      setCloudSync(true);
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on("lobby:rooms", (rooms) => setPublicRooms(rooms || []));
    socket.on("matchmaking:queues", (q) => setQueues(q || { quick: 0, online2: 0, online4: 0 }));

    socket.on("matchmaking:matched", ({ matchId }) => {
      soundManager.play("safe");
      setSearchingQueue(null);
      router.push(`/game/${matchId}`);
    });

    socket.on("room:updated", (room) => {
      setActiveRoom(room);
    });

    socket.on("room:kicked", () => {
      setActiveRoom(null);
      setErrorMsg("You were removed from the room by the host.");
    });

    socket.on("room:started", ({ matchId }) => {
      soundManager.play("safe");
      router.push(`/game/${matchId}`);
    });

    socket.on("notification:new", (notif) => {
      if (notif?.type === "room_invite" && notif.data?.roomCode) {
        soundManager.play("safe");
        setLiveInvite(notif);
      }
    });

    return () => {
      clearTimeout(fallbackTimer);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [router, joinCodeParam]);

  // Serverless Cloud Sync Polling when Socket.IO is unavailable (e.g. Vercel)
  useEffect(() => {
    if (connected || !cloudSync) return;
    const id = setInterval(async () => {
      if (activeRoom?.roomCode) {
        const synced = await syncRoomAction(activeRoom.roomCode);
        if (synced?.ok && synced.room) {
          setActiveRoom(synced.room);
          if (synced.room.status === "playing" && synced.room.matchId) {
            router.push(`/game/${synced.room.matchId}`);
          }
        }
      } else {
        const list = await listPublicRoomsAction();
        if (list?.ok) setPublicRooms(list.rooms || []);
      }
    }, 2000);
    return () => clearInterval(id);
  }, [connected, cloudSync, activeRoom?.roomCode, router]);

  async function startMatchmaking(queueKey) {
    soundManager.play("click");
    setErrorMsg("");
    setStatusMsg("");
    if (connected && socketRef.current) {
      socketRef.current.emit("matchmaking:join", { queueKey }, (res) => {
        if (!res?.ok) {
          setErrorMsg(res?.error || "Matchmaking failed.");
          return;
        }
        if (res.matched && res.matchId) {
          router.push(`/game/${res.matchId}`);
        } else {
          setSearchingQueue({
            key: queueKey,
            waitingCount: res.waitingCount,
            required: res.required,
          });
        }
      });
      return;
    }

    const res = await quickMatchServerlessAction(queueKey);
    if (!res?.ok) {
      setErrorMsg(res?.error || "Matchmaking failed.");
    } else if (res.matched && res.matchId) {
      router.push(`/game/${res.matchId}`);
    } else if (res.room) {
      setActiveRoom(res.room);
    }
  }

  function cancelMatchmaking() {
    soundManager.play("click");
    socketRef.current?.emit("matchmaking:cancel", {}, () => {
      setSearchingQueue(null);
    });
    setSearchingQueue(null);
  }

  async function handleCreateRoom(mode) {
    soundManager.play("click");
    setErrorMsg("");
    if (connected && socketRef.current) {
      socketRef.current.emit(
        "room:create",
        {
          mode,
          maxPlayers: createVariant === "team2v2" ? 4 : createMaxPlayers,
          name: createRoomName,
          variant: createVariant,
        },
        (res) => {
          if (!res?.ok) {
            setErrorMsg(res?.error || "Could not create room.");
            return;
          }
          setActiveRoom(res.room);
        }
      );
      return;
    }
    const res = await createRoomAction({
      mode,
      maxPlayers: createVariant === "team2v2" ? 4 : createMaxPlayers,
      name: createRoomName,
      variant: createVariant,
    });
    if (res?.ok && res.room) setActiveRoom(res.room);
    else setErrorMsg(res?.error || "Could not create room.");
  }

  async function handleJoinCode(codeOverride) {
    soundManager.play("click");
    setErrorMsg("");
    const code = (codeOverride || roomCodeInput).trim().toUpperCase();
    if (code.length !== 6) {
      setErrorMsg("Enter a valid 6-character room code.");
      return;
    }
    if (connected && socketRef.current) {
      socketRef.current.emit("room:join", { roomCode: code }, (res) => {
        if (!res?.ok) {
          setErrorMsg(res?.error || "Could not join room.");
          return;
        }
        setActiveRoom(res.room);
        setLiveInvite(null);
      });
      return;
    }
    const res = await joinRoomAction(code);
    if (res?.ok && res.room) {
      setActiveRoom(res.room);
      setLiveInvite(null);
    } else {
      setErrorMsg(res?.error || "Could not join room.");
    }
  }

  async function handleAddBot(difficulty = "medium") {
    if (!activeRoom) return;
    soundManager.play("click");
    if (connected && socketRef.current) {
      socketRef.current.emit(
        "room:add_bot",
        { roomCode: activeRoom.roomCode, difficulty },
        (res) => {
          if (!res?.ok && res?.error) setErrorMsg(res.error);
        }
      );
      return;
    }
    const res = await addBotToRoomAction(activeRoom.roomCode, difficulty);
    if (res?.ok && res.room) setActiveRoom(res.room);
    else if (res?.error) setErrorMsg(res.error);
  }

  function handleKick(targetUserId) {
    if (!activeRoom) return;
    socketRef.current?.emit(
      "room:kick",
      { roomCode: activeRoom.roomCode, targetUserId },
      (res) => {
        if (!res?.ok && res?.error) setErrorMsg(res.error);
      }
    );
  }

  async function handleLeaveRoom() {
    if (!activeRoom) return;
    soundManager.play("click");
    if (connected && socketRef.current) {
      socketRef.current.emit("room:leave", { roomCode: activeRoom.roomCode }, () => {
        setActiveRoom(null);
      });
      return;
    }
    await leaveRoomAction(activeRoom.roomCode);
    setActiveRoom(null);
  }

  async function handleDeleteRoom() {
    if (!activeRoom) return;
    if (!window.confirm(`Close and permanently delete Room ${activeRoom.roomCode}?`)) return;
    soundManager.play("click");
    const res = await deleteHostedRoomAction(activeRoom.roomCode);
    if (res?.ok) {
      if (connected && socketRef.current) {
        socketRef.current.emit("room:leave", { roomCode: activeRoom.roomCode });
      }
      setActiveRoom(null);
      setStatusMsg(`Room ${activeRoom.roomCode} deleted.`);
      setTimeout(() => setStatusMsg(""), 2500);
    } else if (res?.error) {
      setErrorMsg(res.error);
    }
  }

  async function handleStartMatch() {
    if (!activeRoom) return;
    soundManager.play("click");
    setErrorMsg("");
    if (connected && socketRef.current) {
      socketRef.current.emit("room:start", { roomCode: activeRoom.roomCode }, (res) => {
        if (!res?.ok) {
          setErrorMsg(res?.error || "Could not start match.");
        } else if (res.matchId) {
          router.push(`/game/${res.matchId}`);
        }
      });
      return;
    }
    const res = await startRoomMatchAction(activeRoom.roomCode);
    if (res?.ok && res.matchId) router.push(`/game/${res.matchId}`);
    else setErrorMsg(res?.error || "Could not start match.");
  }

  async function handleInviteFriend(friendUserId) {
    if (!activeRoom) return;
    soundManager.play("click");
    if (connected && socketRef.current) {
      socketRef.current.emit(
        "room:invite_friend",
        { roomCode: activeRoom.roomCode, friendUserId },
        (res) => {
          if (res?.ok) {
            setStatusMsg("Invitation sent!");
            setTimeout(() => setStatusMsg(""), 2500);
          } else if (res?.error) {
            setErrorMsg(res.error);
          }
        }
      );
      return;
    }
    const res = await inviteFriendToRoomAction(activeRoom.roomCode, friendUserId);
    if (res?.ok) {
      setStatusMsg("Invitation sent!");
      setTimeout(() => setStatusMsg(""), 2500);
    }
  }

  async function copyInviteLink() {
    if (!activeRoom) return;
    const shareUrl = `${window.location.origin}/lobby?tab=private&code=${activeRoom.roomCode}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatusMsg(`Room Code: ${activeRoom.roomCode}`);
    }
  }

  async function shareInvite() {
    if (!activeRoom) return;
    const shareUrl = `${window.location.origin}/lobby?tab=private&code=${activeRoom.roomCode}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join my Ludo Royal match!",
          text: `Join Room ${activeRoom.roomCode} on Ludo Royal!`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    copyInviteLink();
  }

  function shareWhatsAppInvite() {
    if (!activeRoom) return;
    soundManager.play("click");
    const shareUrl = `${window.location.origin}/lobby?tab=private&code=${activeRoom.roomCode}`;
    const modeLabel =
      activeRoom.variant === "rush"
        ? "Rush (2 Tokens)"
        : activeRoom.variant === "team2v2"
          ? "2v2 Team Up"
          : "Classic";
    const text = `👑 Join my LUDO ROYAL (${modeLabel}) match!\nRoom Code: ${activeRoom.roomCode}\nJoin Link: ${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  const isHost = activeRoom && String(activeRoom.hostId) === String(user.id);

  return (
    <div className="space-y-5">
      {/* Live Invite Toast */}
      {liveInvite && (
        <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-700 border border-emerald-300/50 p-4 flex items-center justify-between gap-3 shadow-royal">
          <div>
            <p className="text-sm font-black text-white">{liveInvite.title}</p>
            <p className="text-xs text-emerald-100">{liveInvite.body}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleJoinCode(liveInvite.data.roomCode)}
              className="px-3.5 py-2 rounded-xl bg-white text-emerald-900 font-extrabold text-xs"
            >
              Join Now
            </button>
            <button
              type="button"
              onClick={() => setLiveInvite(null)}
              className="px-2 text-emerald-100 text-xs"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-white">Multiplayer Lobby</h1>
          <p className="text-xs text-slate-400">
            Real-time Socket.IO matchmaking & private tables across devices
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border ${
            connected
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
              : "bg-amber-500/15 border-amber-400/40 text-amber-300"
          }`}
        >
          <Wifi className="w-3.5 h-3.5" />
          {connected ? "Connected (Socket.IO)" : cloudSync ? "Connected (Cloud Sync)" : "Connecting..."}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 text-xs text-red-200 font-semibold">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-200 font-semibold">
          {statusMsg}
        </div>
      )}

      {/* Active Waiting Room View */}
      {activeRoom ? (
        <div className="rounded-3xl bg-royal-900 border border-gold-400/40 p-5 sm:p-6 space-y-5 shadow-royal">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <span className="text-[11px] uppercase tracking-widest font-bold text-gold-300">
                {activeRoom.mode === "private" ? "Private Royal Room" : "Public Online Room"} •{" "}
                {activeRoom.variant === "rush"
                  ? "⚡ Rush (2 Tokens)"
                  : activeRoom.variant === "team2v2"
                    ? "🤝 2v2 Team Up"
                    : "Classic Ludo"}
              </span>
              <h2 className="text-xl font-black text-white">{activeRoom.name}</h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="px-4 py-2 rounded-xl bg-royal-950 border border-gold-400/50 text-center">
                <span className="block text-[10px] uppercase text-slate-400">Room Code</span>
                <span className="font-mono text-lg font-black tracking-widest text-gold-300">
                  {activeRoom.roomCode}
                </span>
              </div>
              <button
                type="button"
                onClick={copyInviteLink}
                className="p-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-slate-200"
                title="Copy Invite Link"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={shareInvite}
                className="p-3 rounded-xl bg-gold-500 text-royal-950 font-bold"
                title="Share Invite"
              >
                <Share2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={shareWhatsAppInvite}
                className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs active:scale-95 transition"
                title="Share on WhatsApp"
              >
                WhatsApp
              </button>
            </div>
          </div>

          {/* Room Player Seats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: activeRoom.maxPlayers }).map((_, idx) => {
              const p = activeRoom.players[idx];
              if (!p) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="rounded-2xl border border-dashed border-white/15 bg-royal-950/50 p-4 flex items-center justify-between"
                  >
                    <span className="text-xs text-slate-400 font-semibold">
                      Waiting for Player {idx + 1}...
                    </span>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => handleAddBot("medium")}
                        className="text-xs px-3 py-1.5 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-cyan-300 font-bold flex items-center gap-1"
                      >
                        <Bot className="w-3.5 h-3.5" />
                        + Add Bot
                      </button>
                    )}
                  </div>
                );
              }
              const theme = COLOR_THEMES[p.color] || COLOR_THEMES.red;
              return (
                <div
                  key={p.userId}
                  className="rounded-2xl bg-royal-800/80 border border-white/10 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarBadge avatar={p.avatar} size="sm" online={true} />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        {p.username}
                        {p.isHost && <Crown className="w-3.5 h-3.5 text-gold-400 shrink-0" />}
                        {p.isBot && <Bot className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                      </p>
                      <p className="text-xs text-slate-400 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: theme.hex }}
                        />
                        {theme.label} • {p.playerId}
                      </p>
                    </div>
                  </div>

                  {isHost && String(p.userId) !== String(user.id) && (
                    <button
                      type="button"
                      onClick={() => handleKick(p.userId)}
                      className="p-2 rounded-xl bg-red-500/15 hover:bg-red-500/30 text-red-300"
                      title="Remove Player"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Invite Friends Directly */}
          {friends.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Invite Friends to Room
              </p>
              <div className="flex flex-wrap gap-2">
                {friends.map((f) => (
                  <button
                    key={f.userId}
                    type="button"
                    onClick={() => handleInviteFriend(f.userId)}
                    className="px-3 py-1.5 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-xs font-semibold flex items-center gap-2"
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        f.isOnline ? "bg-emerald-400" : "bg-slate-500"
                      }`}
                    />
                    <span>{f.username}</span>
                    <span className="text-gold-300 font-bold">Invite</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Host Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLeaveRoom}
                className="px-4 py-3 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/10 text-xs font-bold text-slate-200"
              >
                Leave Room
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handleDeleteRoom}
                  className="px-3.5 py-3 rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-xs font-bold text-red-300 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Room
                </button>
              )}
            </div>

            {isHost ? (
              <button
                type="button"
                disabled={activeRoom.players.length < 2}
                onClick={handleStartMatch}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 disabled:opacity-50 text-royal-950 font-black text-sm shadow-gold flex items-center gap-2 active:scale-95 transition"
              >
                <Play className="w-4 h-4 fill-current" />
                Start Match ({activeRoom.players.length}/{activeRoom.maxPlayers})
              </button>
            ) : (
              <span className="text-xs text-gold-300 font-semibold animate-pulse">
                Waiting for host to start the match...
              </span>
            )}
          </div>

          {/* Floating Live Voice + Text Chat for Waiting Room */}
          <LiveCommsPanel
            channelType="room"
            channelId={activeRoom.roomCode}
            currentUser={user}
            players={activeRoom.players}
            socketRef={socketRef}
            socketConnected={connected}
            variant="floating"
          />
        </div>
      ) : (
        <>
          {/* Lobby Mode Tabs */}
          <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-royal-900 border border-white/10">
            {[
              { id: "online", label: "Play Online", icon: Globe },
              { id: "quick", label: "Quick Match", icon: Zap },
              { id: "private", label: "Private Room", icon: KeyRound },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    soundManager.play("click");
                    setTab(t.id);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition ${
                    tab === t.id
                      ? "bg-gradient-to-r from-gold-400 to-gold-500 text-royal-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Matchmaking Radar */}
          {searchingQueue && (
            <div className="rounded-3xl bg-gradient-to-br from-indigo-900/90 to-royal-900 border border-gold-400/50 p-6 text-center space-y-3 shadow-royal">
              <div className="w-14 h-14 rounded-full bg-gold-500/20 border-2 border-gold-400 flex items-center justify-center mx-auto animate-ping" />
              <h3 className="text-lg font-black text-white">Finding Real Opponents...</h3>
              <p className="text-xs text-slate-300">
                Queue: <span className="text-gold-300 font-bold uppercase">{searchingQueue.key}</span> •{" "}
                Players in queue: {queues[searchingQueue.key] || searchingQueue.waitingCount}/{searchingQueue.required}
              </p>
              <button
                type="button"
                onClick={cancelMatchmaking}
                className="px-5 py-2.5 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 text-xs font-bold"
              >
                Cancel Search
              </button>
            </div>
          )}

          {/* TAB 1: ONLINE ARENA */}
          {tab === "online" && !searchingQueue && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-royal-900 border border-blue-400/30 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-white text-lg">Online 2-Player</h3>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 font-bold">
                      {queues.online2} waiting
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Head-to-head online match with automatic server matchmaking.
                  </p>
                  <button
                    type="button"
                    onClick={() => startMatchmaking("online2")}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-600 text-white font-extrabold text-sm active:scale-95 transition"
                  >
                    Find 2P Match
                  </button>
                </div>

                <div className="rounded-3xl bg-royal-900 border border-purple-400/30 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-white text-lg">Online 4-Player</h3>
                    <span className="text-xs px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 font-bold">
                      {queues.online4} waiting
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Classic 4-corner royal showdown with live leaderboard points.
                  </p>
                  <button
                    type="button"
                    onClick={() => startMatchmaking("online4")}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-violet-700 text-white font-extrabold text-sm active:scale-95 transition"
                  >
                    Find 4P Match
                  </button>
                </div>
              </div>

              {/* Open Public Rooms */}
              <div className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-white">Open Public Tables</h3>
                    <p className="text-xs text-slate-400">Join a live room or host your own public table</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCreateRoom("online")}
                    className="px-4 py-2 rounded-xl bg-gold-500 text-royal-950 font-extrabold text-xs"
                  >
                    + Host Public Table
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6 bg-royal-950/60 rounded-2xl">
                    No open public tables right now. Click &ldquo;Host Public Table&rdquo; or use Find Match above!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {publicRooms.map((r) => (
                      <div
                        key={r.roomCode}
                        className="rounded-2xl bg-royal-800/70 border border-white/10 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{r.name}</p>
                          <p className="text-xs text-slate-400">
                            Code <span className="font-mono text-gold-300">{r.roomCode}</span> •{" "}
                            {r.players.length}/{r.maxPlayers} players
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleJoinCode(r.roomCode)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-500 text-royal-950 font-extrabold text-xs shrink-0"
                        >
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: QUICK MATCH */}
          {tab === "quick" && !searchingQueue && (
            <div className="rounded-3xl bg-gradient-to-br from-amber-600/20 via-royal-900 to-royal-950 border border-gold-400/40 p-6 text-center space-y-4">
              <Zap className="w-12 h-12 text-gold-400 mx-auto" />
              <div>
                <h2 className="text-xl font-black text-white">Quick Royal 1v1 Match</h2>
                <p className="text-xs text-slate-300 mt-1 max-w-md mx-auto">
                  Jump directly into a fast-paced 2-player online duel. Currently{" "}
                  <span className="text-gold-300 font-bold">{queues.quick}</span> player(s) in queue.
                </p>
              </div>
              <button
                type="button"
                onClick={() => startMatchmaking("quick")}
                className="px-8 py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold active:scale-95 transition"
              >
                Start Quick Match Now
              </button>
            </div>
          )}

          {/* TAB 3: PRIVATE ROOM */}
          {tab === "private" && !searchingQueue && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Create Private Room */}
              <div className="rounded-3xl bg-royal-900 border border-emerald-400/30 p-5 space-y-4">
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-400" />
                  Create Private Room
                </h3>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">Room Name (optional)</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={createRoomName}
                    onChange={(e) => setCreateRoomName(e.target.value)}
                    placeholder={`${user.username}'s Royal Table`}
                    className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">Game Rules Mode</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "classic", label: "Classic" },
                      { id: "rush", label: "⚡ Rush (2)" },
                      { id: "team2v2", label: "🤝 2v2 Team" },
                    ].map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setCreateVariant(v.id);
                          if (v.id === "team2v2") setCreateMaxPlayers(4);
                        }}
                        className={`py-2 rounded-xl text-xs font-extrabold border ${
                          createVariant === v.id
                            ? "bg-gold-500/20 border-gold-400 text-gold-200"
                            : "bg-royal-800 border-white/10 text-slate-300"
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
                {createVariant !== "team2v2" && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-300 block">Table Size</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[2, 3, 4].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setCreateMaxPlayers(n)}
                          className={`py-2 rounded-xl text-xs font-extrabold border ${
                            createMaxPlayers === n
                              ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                              : "bg-royal-800 border-white/10 text-slate-300"
                          }`}
                        >
                          {n} Players
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleCreateRoom("private")}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-sm active:scale-95 transition"
                >
                  Generate Private Room Code
                </button>
              </div>

              {/* Join By Room Code */}
              <div className="rounded-3xl bg-royal-900 border border-purple-400/30 p-5 space-y-4">
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-purple-400" />
                  Join with Room Code
                </h3>
                <p className="text-xs text-slate-400">
                  Enter the 6-character code shared by your friend to join their table instantly.
                </p>
                <input
                  type="text"
                  maxLength={6}
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                  placeholder="E.G. R7K4M9"
                  className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-center font-mono text-xl font-black tracking-[0.3em] text-gold-300 uppercase focus:outline-none focus:border-purple-400"
                />
                <button
                  type="button"
                  onClick={() => handleJoinCode()}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-black text-sm active:scale-95 transition"
                >
                  Join Private Room
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
