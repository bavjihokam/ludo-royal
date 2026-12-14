"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Headphones,
  MessageCircle,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import { COLOR_THEMES } from "@/lib/game-rules";
import { soundManager } from "@/lib/sound";
import {
  fetchChannelChatAction,
  pollRtcSignalsAction,
  sendChannelChatAction,
  sendRtcSignalAction,
  setVoicePresenceAction,
} from "@/actions/live-comms";
import { deleteMyChatMessageAction } from "@/actions/delete-actions";

const QUICK_MESSAGES = [
  "👋 Hello!",
  "👑 Nice!",
  "🎲 Roll 6!",
  "🔥 Boom!",
  "😂 Oops!",
  "👏 GG!",
  "⚡ Hurry!",
  "🙏 Good luck!",
];

const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

function RemoteAudioPlayer({ stream, muted, onBlocked }) {
  const audioRef = useRef(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el || !stream) return;
    el.srcObject = stream;
    el.muted = Boolean(muted);
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        onBlocked?.();
      });
    }
  }, [stream, muted, onBlocked]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

export default function LiveCommsPanel({
  channelType, // "match" | "room"
  channelId,
  currentUser,
  players = [],
  socketRef,
  socketConnected = false,
  variant = "floating", // "floating" (Lobby) | "controlled" (GameArena)
  open: controlledOpen,
  onOpenChange,
  activeTab: controlledTab,
  onTabChange,
  onStatusChange,
  controlsRef,
}) {
  const myId = String(currentUser?.id || "");
  const normalizedChannelId =
    channelType === "room" ? String(channelId || "").toUpperCase() : String(channelId || "");
  const channelKey = `${channelType}:${normalizedChannelId}`;

  const [internalOpen, setInternalOpen] = useState(false);
  const [internalTab, setInternalTab] = useState("chat"); // "chat" | "voice"
  const isOpen = variant === "controlled" ? Boolean(controlledOpen) : internalOpen;
  const activeTab = variant === "controlled" && controlledTab ? controlledTab : internalTab;

  const setOpen = useCallback(
    (next) => {
      if (variant === "controlled") {
        onOpenChange?.(typeof next === "function" ? next(Boolean(controlledOpen)) : next);
      } else {
        setInternalOpen(next);
      }
    },
    [variant, controlledOpen, onOpenChange]
  );

  const setTab = useCallback(
    (next) => {
      if (variant === "controlled" && onTabChange) {
        onTabChange(next);
      } else {
        setInternalTab(next);
      }
    },
    [variant, onTabChange]
  );

  // Chat state
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastMsg, setToastMsg] = useState(null);

  // Voice state
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceConnecting, setVoiceConnecting] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [mutedPeers, setMutedPeers] = useState({});
  const [voicePeers, setVoicePeers] = useState([]);
  const [peerConnStates, setPeerConnStates] = useState({});
  const [remoteStreams, setRemoteStreams] = useState({}); // peerId -> MediaStream
  const [speakingIds, setSpeakingIds] = useState({});
  const [voiceError, setVoiceError] = useState("");
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  // Lift bottom chat drawer above Android soft keyboard on WebViews & mobile browsers
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateOffset = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardOffset(inset > 40 ? inset : 0);
    };
    updateOffset();
    vv.addEventListener("resize", updateOffset);
    vv.addEventListener("scroll", updateOffset);
    return () => {
      vv.removeEventListener("resize", updateOffset);
      vv.removeEventListener("scroll", updateOffset);
    };
  }, []);

  // Refs for WebRTC & cleanup
  const isOpenRef = useRef(isOpen);
  const activeTabRef = useRef(activeTab);
  const voiceJoinedRef = useRef(voiceJoined);
  const micMutedRef = useRef(micMuted);
  const socketConnectedRef = useRef(socketConnected);
  const localStreamRef = useRef(null);
  const pcsRef = useRef(new Map()); // peerId -> RTCPeerConnection
  const pendingIceRef = useRef(new Map()); // peerId -> RTCIceCandidateInit[]
  const audioCtxRef = useRef(null);
  const analysersRef = useRef(new Map()); // peerId -> { analyser, source, data }
  const chatScrollRef = useRef(null);
  const toastTimerRef = useRef(null);
  const seenMsgIdsRef = useRef(new Set());

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen && activeTab === "chat") {
      setUnreadCount(0);
    }
  }, [isOpen, activeTab]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    voiceJoinedRef.current = voiceJoined;
  }, [voiceJoined]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    socketConnectedRef.current = socketConnected;
  }, [socketConnected]);

  const playerColorById = useMemo(() => {
    const map = {};
    for (const p of players || []) {
      map[String(p.userId)] = p.color;
    }
    return map;
  }, [players]);

  const humanCount = useMemo(
    () => (players || []).filter((p) => !p.isBot).length,
    [players]
  );

  const appendMessages = useCallback(
    (incomingList, { notifyIfClosed = true } = {}) => {
      if (!Array.isArray(incomingList) || incomingList.length === 0) return;
      const fresh = [];
      for (const m of incomingList) {
        if (!m?.id || seenMsgIdsRef.current.has(m.id)) continue;
        seenMsgIdsRef.current.add(m.id);
        fresh.push(m);
      }
      if (fresh.length === 0) return;

      setMessages((prev) => [...prev, ...fresh].slice(-50));

      if (notifyIfClosed && (!isOpenRef.current || activeTabRef.current !== "chat")) {
        const others = fresh.filter((m) => String(m.userId) !== myId);
        if (others.length > 0) {
          setUnreadCount((c) => Math.min(99, c + others.length));
          const latest = others[others.length - 1];
          setToastMsg(latest);
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => setToastMsg(null), 3500);
        }
      }
    },
    [myId]
  );

  // Auto-scroll chat to newest message
  useEffect(() => {
    if (isOpen && activeTab === "chat" && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, activeTab]);

  // Initial chat history fetch when channel mounts/changes
  useEffect(() => {
    seenMsgIdsRef.current = new Set();
    setMessages([]);
    setUnreadCount(0);
    setToastMsg(null);

    if (!normalizedChannelId) return;
    let cancelled = false;
    fetchChannelChatAction({ channelType, channelId: normalizedChannelId }).then((res) => {
      if (!cancelled && res?.ok && Array.isArray(res.messages)) {
        appendMessages(res.messages, { notifyIfClosed: false });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [channelType, normalizedChannelId, appendMessages]);

  // ---------- Web Audio Speaking Detector ----------
  const attachAnalyser = useCallback((peerKey, stream) => {
    try {
      if (!stream || !stream.getAudioTracks().length) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      const existing = analysersRef.current.get(peerKey);
      if (existing) {
        try {
          existing.source.disconnect();
        } catch {}
      }
      const source = audioCtxRef.current.createMediaStreamSource(stream);
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      source.connect(analyser);
      analysersRef.current.set(peerKey, {
        source,
        analyser,
        data: new Uint8Array(analyser.frequencyBinCount),
      });
    } catch {
      // Non-fatal if AudioContext unavailable
    }
  }, []);

  const detachAnalyser = useCallback((peerKey) => {
    const entry = analysersRef.current.get(peerKey);
    if (entry) {
      try {
        entry.source.disconnect();
      } catch {}
      analysersRef.current.delete(peerKey);
    }
  }, []);

  useEffect(() => {
    if (!voiceJoined) {
      setSpeakingIds({});
      return;
    }
    const id = setInterval(() => {
      const next = {};
      for (const [peerKey, entry] of analysersRef.current.entries()) {
        if (peerKey === myId && micMutedRef.current) continue;
        entry.analyser.getByteTimeDomainData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) {
          const v = (entry.data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / entry.data.length);
        if (rms > 0.032) next[peerKey] = true;
      }
      setSpeakingIds((prev) => {
        const prevKeys = Object.keys(prev).sort().join(",");
        const nextKeys = Object.keys(next).sort().join(",");
        return prevKeys === nextKeys ? prev : next;
      });
    }, 180);
    return () => clearInterval(id);
  }, [voiceJoined, myId]);

  // ---------- WebRTC Signaling Transport (Socket.IO + Serverless Fallback) ----------
  const sendSignal = useCallback(
    async (toUserId, kind, payload) => {
      if (socketConnectedRef.current && socketRef?.current?.connected) {
        socketRef.current.emit("voice:signal", {
          channelType,
          channelId: normalizedChannelId,
          toUserId: String(toUserId),
          kind,
          payload,
        });
        return;
      }
      await sendRtcSignalAction({
        channelType,
        channelId: normalizedChannelId,
        toUserId: String(toUserId),
        kind,
        payload,
      });
    },
    [channelType, normalizedChannelId, socketRef]
  );

  const closePeerConnection = useCallback(
    (peerId) => {
      const pid = String(peerId);
      const pc = pcsRef.current.get(pid);
      if (pc) {
        try {
          pc.onicecandidate = null;
          pc.ontrack = null;
          pc.onconnectionstatechange = null;
          pc.close();
        } catch {}
        pcsRef.current.delete(pid);
      }
      pendingIceRef.current.delete(pid);
      detachAnalyser(pid);
      setRemoteStreams((prev) => {
        if (!prev[pid]) return prev;
        const copy = { ...prev };
        delete copy[pid];
        return copy;
      });
      setPeerConnStates((prev) => {
        if (!prev[pid]) return prev;
        const copy = { ...prev };
        delete copy[pid];
        return copy;
      });
    },
    [detachAnalyser]
  );

  const createPeerConnection = useCallback(
    (peerId) => {
      const pid = String(peerId);
      closePeerConnection(pid);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcsRef.current.set(pid, pc);
      setPeerConnStates((prev) => ({ ...prev, [pid]: "connecting" }));

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal(pid, "ice", event.candidate.toJSON ? event.candidate.toJSON() : event.candidate);
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams?.[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => ({ ...prev, [pid]: stream }));
        attachAnalyser(pid, stream);
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        setPeerConnStates((prev) => ({ ...prev, [pid]: st }));
        if (st === "failed" || st === "closed") {
          closePeerConnection(pid);
        }
      };

      return pc;
    },
    [attachAnalyser, closePeerConnection, sendSignal]
  );

  const flushPendingIce = useCallback(async (peerId, pc) => {
    const pid = String(peerId);
    const queued = pendingIceRef.current.get(pid);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(pid);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    }
  }, []);

  const initiateCallToPeer = useCallback(
    async (peerId) => {
      const pid = String(peerId);
      if (!voiceJoinedRef.current || !localStreamRef.current || pid === myId) return;
      const existing = pcsRef.current.get(pid);
      if (existing && ["new", "connecting", "connected"].includes(existing.connectionState)) {
        return;
      }
      try {
        const pc = createPeerConnection(pid);
        const offer = await pc.createOffer({ offerToReceiveAudio: true });
        await pc.setLocalDescription(offer);
        await sendSignal(pid, "offer", {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        });
      } catch (err) {
        console.error("[Voice Offer Error]", err);
      }
    },
    [createPeerConnection, myId, sendSignal]
  );

  const handleIncomingSignal = useCallback(
    async (signal) => {
      if (!signal || signal.channelKey !== channelKey) return;
      if (!voiceJoinedRef.current || !localStreamRef.current) return;

      const fromId = String(signal.fromUserId || "");
      if (!fromId || fromId === myId) return;

      try {
        if (signal.kind === "hangup") {
          closePeerConnection(fromId);
          return;
        }

        if (signal.kind === "offer" && signal.payload?.sdp) {
          const pc = createPeerConnection(fromId);
          await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
          await flushPendingIce(fromId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(fromId, "answer", {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          });
          return;
        }

        if (signal.kind === "answer" && signal.payload?.sdp) {
          const pc = pcsRef.current.get(fromId);
          if (pc && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.payload));
            await flushPendingIce(fromId, pc);
          }
          return;
        }

        if (signal.kind === "ice" && signal.payload) {
          const pc = pcsRef.current.get(fromId);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.payload));
          } else {
            const list = pendingIceRef.current.get(fromId) || [];
            list.push(signal.payload);
            pendingIceRef.current.set(fromId, list.slice(-50));
          }
        }
      } catch (err) {
        console.error("[Voice Signal Error]", err);
      }
    },
    [channelKey, closePeerConnection, createPeerConnection, flushPendingIce, myId, sendSignal]
  );

  const reconcilePeers = useCallback(
    (peersList) => {
      const safePeers = Array.isArray(peersList) ? peersList : [];
      setVoicePeers(safePeers);

      if (!voiceJoinedRef.current) return;
      const activeIds = new Set(safePeers.map((p) => String(p.userId)));

      // Close stale connections
      for (const existingId of Array.from(pcsRef.current.keys())) {
        if (!activeIds.has(existingId)) {
          closePeerConnection(existingId);
        }
      }

      // Deterministic initiator (smaller userId creates offer to prevent glare)
      for (const peer of safePeers) {
        const pid = String(peer.userId);
        if (pid === myId) continue;
        if (myId < pid) {
          initiateCallToPeer(pid);
        }
      }
    },
    [closePeerConnection, initiateCallToPeer, myId]
  );

  // ---------- Join / Leave / Mute Voice ----------
  const leaveVoice = useCallback(async () => {
    const wasJoined = voiceJoinedRef.current;
    voiceJoinedRef.current = false;
    setVoiceJoined(false);
    setVoiceConnecting(false);
    setMicMuted(false);
    setAudioBlocked(false);

    // Notify peers and close all connections
    for (const pid of Array.from(pcsRef.current.keys())) {
      if (wasJoined) {
        sendSignal(pid, "hangup", {}).catch(() => {});
      }
      closePeerConnection(pid);
    }

    // Stop microphone completely
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {}
      }
      localStreamRef.current = null;
    }
    detachAnalyser(myId);

    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }

    if (wasJoined) {
      if (socketConnectedRef.current && socketRef?.current?.connected) {
        socketRef.current.emit("voice:leave", {
          channelType,
          channelId: normalizedChannelId,
        });
      } else {
        setVoicePresenceAction({
          channelType,
          channelId: normalizedChannelId,
          active: false,
        }).catch(() => {});
      }
    }
  }, [channelType, normalizedChannelId, closePeerConnection, detachAnalyser, myId, sendSignal, socketRef]);

  const joinVoice = useCallback(async () => {
    if (voiceJoinedRef.current || voiceConnecting) return;
    setVoiceError("");
    setVoiceConnecting(true);

    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Voice chat requires a secure HTTPS browser with microphone support."
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });

      localStreamRef.current = stream;
      voiceJoinedRef.current = true;
      setVoiceJoined(true);
      setMicMuted(false);
      micMutedRef.current = false;
      attachAnalyser(myId, stream);
      soundManager.play("safe");

      if (socketConnectedRef.current && socketRef?.current?.connected) {
        socketRef.current.emit(
          "voice:join",
          { channelType, channelId: normalizedChannelId, muted: false },
          (res) => {
            setVoiceConnecting(false);
            if (!res?.ok) {
              setVoiceError(res?.error || "Could not join voice channel.");
              leaveVoice();
              return;
            }
            reconcilePeers(res.peers || []);
          }
        );
      } else {
        const res = await setVoicePresenceAction({
          channelType,
          channelId: normalizedChannelId,
          active: true,
          muted: false,
        });
        setVoiceConnecting(false);
        if (!res?.ok) {
          setVoiceError(res?.error || "Could not join voice channel.");
          leaveVoice();
          return;
        }
        reconcilePeers(res.peers || []);
      }
    } catch (err) {
      setVoiceConnecting(false);
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone permission denied. Allow mic access in browser settings."
          : err?.name === "NotFoundError"
            ? "No microphone detected on this device."
            : err?.message || "Could not start voice chat.";
      setVoiceError(msg);
      await leaveVoice();
    }
  }, [
    attachAnalyser,
    channelType,
    leaveVoice,
    myId,
    normalizedChannelId,
    reconcilePeers,
    socketRef,
    voiceConnecting,
  ]);

  const toggleMicMute = useCallback(() => {
    if (!voiceJoinedRef.current || !localStreamRef.current) return;
    const nextMuted = !micMutedRef.current;
    micMutedRef.current = nextMuted;
    setMicMuted(nextMuted);

    for (const track of localStreamRef.current.getAudioTracks()) {
      track.enabled = !nextMuted;
    }

    if (socketConnectedRef.current && socketRef?.current?.connected) {
      socketRef.current.emit("voice:mute_state", {
        channelType,
        channelId: normalizedChannelId,
        muted: nextMuted,
      });
    } else {
      setVoicePresenceAction({
        channelType,
        channelId: normalizedChannelId,
        active: true,
        muted: nextMuted,
      }).catch(() => {});
    }
  }, [channelType, normalizedChannelId, socketRef]);

  const toggleVoice = useCallback(() => {
    if (voiceJoinedRef.current) {
      leaveVoice();
    } else {
      joinVoice();
    }
  }, [joinVoice, leaveVoice]);

  // Cleanup voice when channel changes or component unmounts
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      leaveVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelKey]);

  // ---------- Socket.IO Listeners (Chat + Voice Signaling) ----------
  useEffect(() => {
    const socket = socketRef?.current;
    if (!socket || !socketConnected || !normalizedChannelId) return;

    const chatEvent = channelType === "room" ? "room:chat_message" : "match:chat_message";

    const onChatMsg = (msg) => {
      appendMessages([msg], { notifyIfClosed: true });
    };

    const onVoicePeers = ({ channelKey: key, peers }) => {
      if (key !== channelKey) return;
      reconcilePeers(peers || []);
    };

    const onVoicePeerLeft = ({ channelKey: key, userId }) => {
      if (key !== channelKey) return;
      closePeerConnection(userId);
    };

    const onVoiceSignal = (signal) => {
      handleIncomingSignal(signal);
    };

    socket.on(chatEvent, onChatMsg);
    socket.on("voice:peers", onVoicePeers);
    socket.on("voice:peer_left", onVoicePeerLeft);
    socket.on("voice:signal", onVoiceSignal);

    // Fetch current voice peers in channel
    socket.emit("voice:peers_get", { channelType, channelId: normalizedChannelId }, (res) => {
      if (res?.ok && Array.isArray(res.peers)) {
        reconcilePeers(res.peers);
      }
    });

    // If user was already in voice when socket reconnected, re-announce
    if (voiceJoinedRef.current) {
      socket.emit(
        "voice:join",
        { channelType, channelId: normalizedChannelId, muted: micMutedRef.current },
        (res) => {
          if (res?.ok) reconcilePeers(res.peers || []);
        }
      );
    }

    return () => {
      socket.off(chatEvent, onChatMsg);
      socket.off("voice:peers", onVoicePeers);
      socket.off("voice:peer_left", onVoicePeerLeft);
      socket.off("voice:signal", onVoiceSignal);
    };
  }, [
    appendMessages,
    channelKey,
    channelType,
    closePeerConnection,
    handleIncomingSignal,
    normalizedChannelId,
    reconcilePeers,
    socketConnected,
    socketRef,
  ]);

  // ---------- Serverless Cloud Sync Polling (Vercel Fallback) ----------
  useEffect(() => {
    if (socketConnected || !normalizedChannelId) return;

    const intervalMs = voiceJoined ? 1100 : 2500;
    let busy = false;

    const tick = async () => {
      if (busy || (typeof document !== "undefined" && document.hidden && !voiceJoinedRef.current)) return;
      busy = true;
      try {
        const res = await pollRtcSignalsAction({
          channelType,
          channelId: normalizedChannelId,
          active: voiceJoinedRef.current,
          muted: micMutedRef.current,
        });
        if (!res?.ok) return;
        if (Array.isArray(res.chatMessages)) {
          appendMessages(res.chatMessages, { notifyIfClosed: true });
        }
        reconcilePeers(res.peers || []);
        if (Array.isArray(res.signals) && res.signals.length > 0) {
          for (const sig of res.signals) {
            await handleIncomingSignal(sig);
          }
        }
      } finally {
        busy = false;
      }
    };

    tick();
    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [
    appendMessages,
    channelType,
    handleIncomingSignal,
    normalizedChannelId,
    reconcilePeers,
    socketConnected,
    voiceJoined,
  ]);

  // ---------- Send Text Chat ----------
  async function handleSendChat(overrideText) {
    const clean = String(overrideText ?? chatInput).trim();
    if (!clean || sendingChat) return;
    setChatError("");
    setSendingChat(true);

    try {
      if (socketConnected && socketRef?.current?.connected) {
        const eventName = channelType === "room" ? "room:chat" : "match:chat";
        const payload =
          channelType === "room"
            ? { roomCode: normalizedChannelId, message: clean }
            : { matchId: normalizedChannelId, message: clean };

        socketRef.current.emit(eventName, payload, (res) => {
          setSendingChat(false);
          if (res?.ok) {
            if (res.msg) appendMessages([res.msg], { notifyIfClosed: false });
            if (overrideText === undefined) setChatInput("");
          } else if (res?.error) {
            setChatError(res.error);
          }
        });
        return;
      }

      const res = await sendChannelChatAction({
        channelType,
        channelId: normalizedChannelId,
        message: clean,
      });
      if (res?.ok && res.msg) {
        appendMessages([res.msg], { notifyIfClosed: false });
        if (overrideText === undefined) setChatInput("");
      } else if (res?.error) {
        setChatError(res.error);
      }
    } finally {
      if (!socketConnected) setSendingChat(false);
    }
  }

  // Expose live status & controls to parent (GameArena)
  useEffect(() => {
    if (controlsRef) {
      controlsRef.current = { toggleVoice, toggleMicMute, joinVoice, leaveVoice };
    }
  }, [controlsRef, joinVoice, leaveVoice, toggleMicMute, toggleVoice]);

  useEffect(() => {
    onStatusChange?.({
      voiceJoined,
      voiceConnecting,
      micMuted,
      voicePeerCount: voicePeers.length,
      unreadCount,
      speakingIds,
    });
  }, [
    onStatusChange,
    voiceJoined,
    voiceConnecting,
    micMuted,
    voicePeers.length,
    unreadCount,
    speakingIds,
  ]);

  const handleAudioBlocked = useCallback(() => {
    setAudioBlocked(true);
  }, []);

  function unlockBlockedAudio() {
    setAudioBlocked(false);
    document.querySelectorAll("audio").forEach((el) => {
      el.play().catch(() => {});
    });
  }

  async function handleDeleteChatMsg(messageId) {
    if (!window.confirm("Delete this message?")) return;
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    await deleteMyChatMessageAction({
      channelType,
      channelId: normalizedChannelId,
      messageId,
    });
  }

  return (
    <>
      {/* Hidden Remote Peer Audio Players */}
      {Object.entries(remoteStreams).map(([peerId, stream]) => (
        <RemoteAudioPlayer
          key={peerId}
          stream={stream}
          muted={speakerMuted || Boolean(mutedPeers[peerId])}
          onBlocked={handleAudioBlocked}
        />
      ))}

      {/* Incoming Chat Toast Bubble (when drawer is closed) */}
      {toastMsg && (!isOpen || activeTab !== "chat") && (
        <button
          type="button"
          onClick={() => {
            setToastMsg(null);
            setTab("chat");
            setOpen(true);
          }}
          className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] sm:max-w-sm px-3.5 py-2 rounded-2xl bg-royal-900/95 backdrop-blur border border-gold-400/60 shadow-royal flex items-center gap-2 text-left active:scale-95 transition"
        >
          <AvatarBadge avatar={toastMsg.avatar || "crown"} size="xs" />
          <div className="min-w-0">
            <p className="text-[11px] font-black text-gold-300 truncate">{toastMsg.username}</p>
            <p className="text-xs text-white truncate">{toastMsg.message}</p>
          </div>
        </button>
      )}

      {/* Floating Pill Trigger (Used in Private/Online Waiting Room Lobby) */}
      {variant === "floating" && (
        <div className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!voiceJoined) {
                setTab("voice");
                setOpen(true);
                joinVoice();
              } else {
                toggleMicMute();
              }
            }}
            className={`h-11 px-3.5 rounded-full border shadow-royal font-extrabold text-xs flex items-center gap-1.5 active:scale-95 transition ${
              voiceJoined
                ? micMuted
                  ? "bg-amber-500/95 border-amber-300 text-royal-950"
                  : "bg-emerald-500 border-emerald-300 text-royal-950"
                : "bg-royal-900/95 border-gold-400/50 text-gold-200 hover:bg-royal-800"
            }`}
            title={voiceJoined ? (micMuted ? "Unmute Mic" : "Mute Mic") : "Join Live Voice"}
          >
            {voiceJoined ? (
              micMuted ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4 animate-pulse" />
              )
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>
              {voiceConnecting
                ? "Joining..."
                : voiceJoined
                  ? micMuted
                    ? "Muted"
                    : `Live (${voicePeers.length})`
                  : voicePeers.length > 0
                    ? `Voice (${voicePeers.length})`
                    : "Voice"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("chat");
              setOpen((o) => !o);
            }}
            className="relative h-11 px-3.5 rounded-full bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 border border-gold-200/60 shadow-gold font-black text-xs flex items-center gap-1.5 active:scale-95 transition"
            aria-label="Open Room Chat & Voice"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Chat</span>
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center border border-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Sleek Bottom-Sheet Drawer (Live Voice + Live Text Chat) */}
      {isOpen && (
        <div
          className="fixed inset-x-0 bottom-0 z-50 px-2 pb-2 sm:pb-3 pointer-events-none transition-[bottom] duration-150"
          style={keyboardOffset > 0 ? { bottom: `${keyboardOffset}px` } : undefined}
        >
          <div className="pointer-events-auto w-full max-w-lg mx-auto rounded-3xl bg-royal-900/98 backdrop-blur-md border-2 border-gold-400/45 shadow-royal overflow-hidden">
            {/* Drawer Top Tabs & Close */}
            <div className="px-3.5 py-2.5 bg-royal-950/75 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 bg-royal-900 p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setTab("chat")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                    activeTab === "chat"
                      ? "bg-gold-500 text-royal-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Live Chat</span>
                  {unreadCount > 0 && activeTab !== "chat" && (
                    <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px]">
                      {unreadCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setTab("voice")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition ${
                    activeTab === "voice"
                      ? "bg-emerald-500 text-royal-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Voice ({voicePeers.length})</span>
                  {voiceJoined && (
                    <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {voiceJoined && (
                  <button
                    type="button"
                    onClick={toggleMicMute}
                    className={`p-2 rounded-xl border text-xs font-bold ${
                      micMuted
                        ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                        : "bg-emerald-500/20 border-emerald-400/50 text-emerald-300"
                    }`}
                    title={micMuted ? "Unmute Mic" : "Mute Mic"}
                  >
                    {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-2 rounded-xl bg-royal-800 hover:bg-royal-700 text-slate-300"
                  aria-label="Close Live Comms"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* TAB 1: LIVE TEXT CHAT & QUICK EMOJIS */}
            {activeTab === "chat" && (
              <div className="p-3.5 space-y-2.5">
                {/* Quick Phrases Row (horizontal scroll on small phones) */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  {QUICK_MESSAGES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendChat(q)}
                      className="shrink-0 text-xs px-2.5 py-1.5 rounded-full bg-royal-800 hover:bg-royal-700 border border-white/10 font-bold text-slate-100 active:scale-95 transition"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {/* Messages Feed */}
                <div
                  ref={chatScrollRef}
                  className="h-44 overflow-y-auto space-y-2 bg-royal-950/75 rounded-2xl p-3 border border-white/5"
                >
                  {messages.length === 0 ? (
                    <p className="text-slate-500 text-center py-12 text-xs">
                      Say hi to online players or tap a quick emoji above!
                    </p>
                  ) : (
                    messages.map((m) => {
                      const isMe = String(m.userId) === myId;
                      const color = playerColorById[String(m.userId)];
                      const theme = color ? COLOR_THEMES[color] : null;
                      return (
                        <div
                          key={m.id}
                          className={`flex items-start gap-2 ${isMe ? "flex-row-reverse" : ""}`}
                        >
                          <AvatarBadge avatar={m.avatar || "crown"} size="xs" />
                          <div
                            className={`max-w-[78%] rounded-2xl px-3 py-1.5 text-xs sm:text-sm leading-snug ${
                              isMe
                                ? "bg-gold-500/20 border border-gold-400/40 text-white"
                                : "bg-royal-800/90 border border-white/10 text-slate-100"
                            }`}
                          >
                            <div
                              className={`flex items-center gap-1.5 mb-0.5 ${
                                isMe ? "justify-end" : ""
                              }`}
                            >
                              {theme && (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: theme.hex }}
                                />
                              )}
                              <span className="text-[11px] font-extrabold text-gold-300">
                                {isMe ? "You" : m.username}
                              </span>
                              {isMe && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChatMsg(m.id)}
                                  className="text-red-300/75 hover:text-red-300 p-0.5"
                                  title="Delete message"
                                  aria-label="Delete message"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <p className="break-words">{m.message}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {chatError && (
                  <p className="text-[11px] text-red-300 font-semibold px-1">{chatError}</p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendChat();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onFocus={(e) => {
                      setTimeout(() => {
                        e.target.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }, 220);
                    }}
                    placeholder="Type a message..."
                    maxLength={160}
                    className="flex-1 bg-royal-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-gold-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="px-4 py-2.5 rounded-xl bg-gold-500 disabled:opacity-50 text-royal-950 font-black active:scale-95 transition"
                    aria-label="Send message"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            )}

            {/* TAB 2: LIVE VOICE CHAT (WebRTC) */}
            {activeTab === "voice" && (
              <div className="p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 bg-royal-950/75 border border-white/10 rounded-2xl p-3">
                  <div>
                    <p className="text-xs font-black text-white flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          voiceJoined ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
                        }`}
                      />
                      {voiceJoined ? "Live Voice Connected" : "Live Voice Chat"}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {voiceJoined
                        ? `${voicePeers.length} player(s) on voice • Peer-to-peer audio`
                        : humanCount <= 1
                          ? "Join voice now — players who join this room can talk live"
                          : `${voicePeers.length} player(s) in voice • Tap Join to talk`}
                    </p>
                  </div>

                  {!voiceJoined ? (
                    <button
                      type="button"
                      disabled={voiceConnecting}
                      onClick={joinVoice}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-black text-xs flex items-center gap-1.5 shadow active:scale-95 transition shrink-0"
                    >
                      <PhoneCall className="w-4 h-4" />
                      {voiceConnecting ? "Starting..." : "Join Voice"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={leaveVoice}
                      className="px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-black text-xs flex items-center gap-1.5 active:scale-95 transition shrink-0"
                    >
                      <PhoneOff className="w-4 h-4" />
                      Leave
                    </button>
                  )}
                </div>

                {voiceError && (
                  <div className="rounded-xl bg-red-500/15 border border-red-500/40 px-3 py-2 text-xs text-red-200 font-semibold">
                    {voiceError}
                  </div>
                )}

                {audioBlocked && (
                  <button
                    type="button"
                    onClick={unlockBlockedAudio}
                    className="w-full py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold"
                  >
                    🔊 Tap here to enable incoming voice audio
                  </button>
                )}

                {/* Quick Mic & Speaker Controls when joined */}
                {voiceJoined && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={toggleMicMute}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 active:scale-95 transition ${
                        micMuted
                          ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
                          : "bg-emerald-500/20 border-emerald-400/50 text-emerald-200"
                      }`}
                    >
                      {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      {micMuted ? "Mic Muted" : "Mic Live"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpeakerMuted((s) => !s)}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 active:scale-95 transition ${
                        speakerMuted
                          ? "bg-red-500/20 border-red-400/50 text-red-200"
                          : "bg-royal-800 border-white/15 text-slate-100"
                      }`}
                    >
                      {speakerMuted ? (
                        <VolumeX className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                      {speakerMuted ? "Speaker Muted" : "Speaker On"}
                    </button>
                  </div>
                )}

                {/* Active Voice Participants List */}
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {voicePeers.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-5 bg-royal-950/60 rounded-2xl border border-white/5">
                      No one is on voice yet. Tap &ldquo;Join Voice&rdquo; to start talking!
                    </p>
                  ) : (
                    voicePeers.map((peer) => {
                      const pid = String(peer.userId);
                      const isMe = pid === myId;
                      const isSpeaking = Boolean(speakingIds[pid]);
                      const isPeerMutedLocally = Boolean(mutedPeers[pid]);
                      const connState = peerConnStates[pid];

                      return (
                        <div
                          key={pid}
                          className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 transition ${
                            isSpeaking
                              ? "bg-emerald-500/15 border-emerald-400/60"
                              : "bg-royal-950/70 border-white/10"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`rounded-full p-0.5 ${
                                isSpeaking ? "ring-2 ring-emerald-400" : ""
                              }`}
                            >
                              <AvatarBadge avatar={peer.avatar || "crown"} size="xs" online={true} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {peer.username} {isMe ? "(You)" : ""}
                              </p>
                              <p className="text-[10px] text-slate-400 font-semibold">
                                {peer.muted
                                  ? "Mic muted"
                                  : isSpeaking
                                    ? "Speaking..."
                                    : isMe
                                      ? "Mic active"
                                      : connState === "connected"
                                        ? "Audio connected"
                                        : voiceJoined
                                          ? "Connecting audio..."
                                          : "In voice channel"}
                              </p>
                            </div>
                          </div>

                          {!isMe && voiceJoined && (
                            <button
                              type="button"
                              onClick={() =>
                                setMutedPeers((prev) => ({ ...prev, [pid]: !prev[pid] }))
                              }
                              className={`p-2 rounded-xl border text-xs ${
                                isPeerMutedLocally
                                  ? "bg-red-500/20 border-red-400/40 text-red-300"
                                  : "bg-royal-800 border-white/10 text-slate-200"
                              }`}
                              title={
                                isPeerMutedLocally ? "Unmute this player" : "Mute this player"
                              }
                            >
                              {isPeerMutedLocally ? (
                                <VolumeX className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
