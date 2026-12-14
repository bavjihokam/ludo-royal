"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { fetchFriendDmAction, sendFriendDmAction } from "@/actions/social-chat";

export default function FriendDmDrawer({ friend, currentUserId, onClose }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!friend?.id) return;
    let alive = true;
    const load = async () => {
      const res = await fetchFriendDmAction(friend.id);
      if (alive && res?.ok) setMessages(res.messages || []);
    };
    load();
    const id = setInterval(load, 2800);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [friend?.id]);

  async function handleSend(e) {
    e.preventDefault();
    if (!text.trim() || busy || !friend?.id) return;
    setBusy(true);
    const res = await sendFriendDmAction(friend.id, text);
    setBusy(false);
    if (res?.ok) {
      setText("");
      const fresh = await fetchFriendDmAction(friend.id);
      if (fresh?.ok) setMessages(fresh.messages || []);
    }
  }

  if (!friend) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-royal-900 border border-gold-400/40 shadow-royal flex flex-col max-h-[82dvh]">
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <MessageCircle className="w-4 h-4 text-gold-300 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-black text-white truncate">{friend.username}</p>
              <p className="text-[10px] text-slate-400 font-mono">{friend.playerId}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl bg-royal-800 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2 min-h-[220px]">
          {messages.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              Start a private 1-on-1 chat with {friend.username}!
            </p>
          ) : (
            messages.map((m) => {
              const mine = String(m.fromUserId) === String(currentUserId);
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs ${
                      mine
                        ? "bg-gold-500 text-royal-950 font-bold"
                        : "bg-royal-800 text-white border border-white/10"
                    }`}
                  >
                    <p className="break-words">{m.text}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSend} className="p-3 border-t border-white/10 flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={240}
            placeholder="Write a message..."
            className="flex-1 min-w-0 rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="px-4 py-2.5 rounded-xl bg-gold-500 text-royal-950 font-black text-xs flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
