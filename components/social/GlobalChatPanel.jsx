"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Globe, MessageSquare, Send, Trash2 } from "lucide-react";
import {
  deleteGlobalChatAction,
  fetchGlobalChatAction,
  postGlobalChatAction,
} from "@/actions/social-chat";
import { formatStateBadge } from "@/lib/indian-states";
import { useLang } from "@/components/common/LanguageProvider";

export default function GlobalChatPanel({ currentUser, onJoinRoomCode }) {
  const router = useRouter();
  const { t } = useLang();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [error, setError] = useState("");

  async function refresh() {
    const res = await fetchGlobalChatAction();
    if (res?.ok && Array.isArray(res.messages)) {
      setMessages(res.messages);
    }
  }

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) refresh();
    }, 4000);
    return () => clearInterval(id);
  }, []);

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    const res = await postGlobalChatAction(text);
    setBusy(false);
    if (res.ok) {
      setText("");
      refresh();
    } else {
      setError(res.error || "Could not send message.");
    }
  }

  async function handleDelete(id) {
    await deleteGlobalChatAction(id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
  }

  return (
    <section className="rounded-3xl bg-royal-900/95 border border-white/10 p-4 sm:p-5 space-y-3 shadow-royal">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white">{t("lobbyChatTitle")}</h3>
            <p className="text-[11px] text-slate-400">{t("lobbyChatSub")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="px-3 py-1.5 rounded-xl bg-royal-800 border border-white/10 text-[11px] font-bold text-gold-300"
        >
          {open ? t("hide") : t("show")}
        </button>
      </div>

      {open && (
        <>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {messages.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 flex flex-col items-center gap-1">
                <MessageSquare className="w-5 h-5 opacity-40" />
                No messages yet — say hi or drop your room code!
              </div>
            ) : (
              messages.map((m) => {
                const stateTag = formatStateBadge(m.stateCode);
                return (
                  <div
                    key={m.id}
                    className="rounded-xl bg-royal-950/80 border border-white/5 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-black text-gold-300">{m.username}</span>
                        {stateTag && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-bold">
                            {stateTag}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-100 break-words">{m.text}</p>
                      {m.roomCode && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onJoinRoomCode) onJoinRoomCode(m.roomCode);
                            else router.push(`/lobby?code=${m.roomCode}`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-mono font-black text-[11px] active:scale-95 transition"
                        >
                          🎮 Tap to Join Room: {m.roomCode}
                        </button>
                      )}
                    </div>
                    {currentUser && String(m.userId) === String(currentUser.id) && (
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="text-slate-500 hover:text-red-400 p-1 shrink-0"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {error && <p className="text-xs text-red-300 font-bold">{error}</p>}

          <form onSubmit={handleSend} className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={200}
              placeholder="Say hi or paste your 6-char room code..."
              className="flex-1 min-w-0 rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-white"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="px-4 py-2.5 rounded-xl bg-gold-500 text-royal-950 font-black text-xs flex items-center gap-1 shrink-0"
            >
              <Send className="w-3.5 h-3.5" /> {t("send")}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
