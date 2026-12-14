"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import {
  deleteSingleNotificationAction,
  fetchMyNotificationsAction,
  markNotificationsReadAction,
} from "@/actions/notifications";
import { clearMyNotificationsAction } from "@/actions/delete-actions";
import { soundManager } from "@/lib/sound";

export default function NotificationBell({ user }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [osAlerts, setOsAlerts] = useState(false);
  const lastAlertIdRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("lr_os_alerts") === "1") setOsAlerts(true);
    } catch {
      // ignore
    }
  }, []);

  async function toggleOsAlerts() {
    if (osAlerts) {
      setOsAlerts(false);
      try { localStorage.setItem("lr_os_alerts", "0"); } catch {}
      return;
    }
    if (typeof window !== "undefined" && window.LudoRoyalNative?.showNativeNotification) {
      setOsAlerts(true);
      try { localStorage.setItem("lr_os_alerts", "1"); } catch {}
      window.LudoRoyalNative.showNativeNotification("Ludo Royal Alerts Active!", "You will now receive invite & match alerts here.");
      return;
    }
    if (typeof Notification !== "undefined") {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        setOsAlerts(true);
        try { localStorage.setItem("lr_os_alerts", "1"); } catch {}
        new Notification("Ludo Royal Alerts Active!", { body: "You will now receive match & friend alerts!", icon: "/icons/icon-192.png" });
      }
    }
  }

  async function refresh() {
    if (!user) return;
    const res = await fetchMyNotificationsAction();
    if (res?.ok) {
      const nextItems = res.items || [];
      const newestUnread = nextItems.find((n) => !n.read);
      if (newestUnread && lastAlertIdRef.current && newestUnread.id !== lastAlertIdRef.current && osAlerts) {
        if (typeof window !== "undefined" && window.LudoRoyalNative?.showNativeNotification) {
          window.LudoRoyalNative.showNativeNotification(newestUnread.title || "Ludo Royal", newestUnread.message || newestUnread.body || "New alert!");
        } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(newestUnread.title || "Ludo Royal", {
            body: newestUnread.message || newestUnread.body || "New alert!",
            icon: "/icons/icon-192.png",
          });
        }
      }
      if (newestUnread) lastAlertIdRef.current = newestUnread.id;
      setItems(nextItems);
      setUnreadCount(res.unreadCount || 0);
    }
  }

  useEffect(() => {
    if (!user) return;
    refresh();
    const id = setInterval(() => {
      if (typeof document !== "undefined" && !document.hidden) refresh();
    }, 20000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  if (!user) return null;

  async function toggleOpen() {
    soundManager.play("click");
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      await refresh();
      setLoading(false);
      if (unreadCount > 0) {
        setUnreadCount(0);
        markNotificationsReadAction().catch(() => {});
      }
    }
  }

  async function handleDeleteOne(id) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    await deleteSingleNotificationAction(id);
  }

  async function handleClearAll() {
    if (!window.confirm("Clear all notifications?")) return;
    setItems([]);
    setUnreadCount(0);
    await clearMyNotificationsAction();
  }

  return (
    <div ref={boxRef} className="relative shrink-0">
      <button
        type="button"
        onClick={toggleOpen}
        className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-royal-800 hover:bg-royal-700 border border-white/15 flex items-center justify-center text-slate-100 active:scale-95 transition"
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell className="w-4 h-4 text-gold-300" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center border border-royal-950">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-12 z-50 w-[calc(100vw-1rem)] max-w-sm rounded-3xl bg-royal-900/98 backdrop-blur-md border-2 border-gold-400/40 shadow-royal overflow-hidden">
          <div className="px-4 py-3 bg-royal-950/80 border-b border-white/10 flex items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-gold-300 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              Notifications ({items.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleOsAlerts}
                className={`text-[10px] font-black px-2 py-1 rounded-lg border ${
                  osAlerts
                    ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                    : "bg-royal-800 border-white/10 text-slate-300"
                }`}
                title="Enable Phone Notification Bar Alerts"
              >
                {osAlerts ? "🔔 On" : "🔕 Alerts"}
              </button>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="text-[11px] font-bold text-red-300 hover:text-red-200 px-2 py-1 rounded-lg bg-red-500/15"
                >
                  Clear All
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg bg-royal-800 text-slate-300"
                aria-label="Close notifications"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
            {loading && items.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-8">Loading...</p>
            ) : items.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <CheckCheck className="w-7 h-7 text-slate-600 mx-auto" />
                <p className="text-xs font-bold text-slate-400">You&apos;re all caught up!</p>
              </div>
            ) : (
              items.map((n) => (
                <div key={n.id} className="p-3.5 flex items-start justify-between gap-2.5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-black text-white">{n.title}</p>
                    <p className="text-[11px] text-slate-300 leading-snug">{n.body}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {n.type === "room_invite" && n.data?.roomCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            router.push(`/lobby?tab=private&code=${n.data.roomCode}`);
                          }}
                          className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-emerald-500 text-royal-950"
                        >
                          Join Room {n.data.roomCode} →
                        </button>
                      )}
                      {n.type === "friend_request" && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            router.push("/friends");
                          }}
                          className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-gold-400 text-royal-950"
                        >
                          View Request →
                        </button>
                      )}
                      {n.createdAt && (
                        <span className="text-[10px] text-slate-500">
                          {new Date(n.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(n.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-500/15 shrink-0"
                    title="Delete notification"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
