"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Wrench } from "lucide-react";
import { saveLiveOpsAction } from "@/actions/admin-ops";

export default function AdminLiveOpsForm({ initialOps }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const fd = new FormData(e.currentTarget);
    const res = await saveLiveOpsAction(fd);
    setBusy(false);
    setMsg(res.ok ? res.message : res.error || "Failed to update.");
    if (res.ok) router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-royal-900 border border-gold-400/35 p-5 space-y-5"
    >
      <div>
        <h2 className="text-base font-black text-gold-300 flex items-center gap-2">
          <Megaphone className="w-5 h-5" /> Live Ops — Announcement Ticker & Maintenance Switch
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Push a live announcement bar to all players or enable Emergency Maintenance Mode (Admin panel stays accessible).
        </p>
      </div>

      {/* Global Announcement Banner */}
      <div className="rounded-xl bg-royal-950/75 border border-white/10 p-4 space-y-3">
        <label className="flex items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
          <input
            type="checkbox"
            name="announcementEnabled"
            defaultChecked={Boolean(initialOps?.announcementEnabled)}
            className="w-4 h-4 accent-gold-400"
          />
          Show Live Announcement Ticker to All Players
        </label>

        <div className="grid sm:grid-cols-3 gap-3">
          <input
            name="announcementText"
            defaultValue={initialOps?.announcementText || ""}
            maxLength={200}
            placeholder="🔥 Sunday 8 PM Mega Cup — Redeem ROYAL500!"
            className="sm:col-span-2 rounded-xl bg-royal-900 border border-white/15 px-3 py-2.5 text-sm text-white"
          />
          <select
            name="announcementTone"
            defaultValue={initialOps?.announcementTone || "gold"}
            className="rounded-xl bg-royal-900 border border-white/15 px-3 py-2.5 text-sm text-white"
          >
            <option value="gold">Gold (Royal)</option>
            <option value="emerald">Emerald (Promo)</option>
            <option value="purple">Purple (Tournament)</option>
            <option value="red">Red (Urgent Alert)</option>
          </select>
        </div>

        <input
          name="announcementLink"
          defaultValue={initialOps?.announcementLink || ""}
          placeholder="Optional click link (e.g. /tournaments or /rewards)"
          className="w-full rounded-xl bg-royal-900 border border-white/15 px-3 py-2 text-xs text-white"
        />
      </div>

      {/* Maintenance Mode */}
      <div className="rounded-xl bg-red-950/25 border border-red-500/30 p-4 space-y-3">
        <label className="flex items-center gap-2.5 text-sm font-bold text-red-200 cursor-pointer">
          <input
            type="checkbox"
            name="maintenanceMode"
            defaultChecked={Boolean(initialOps?.maintenanceMode)}
            className="w-4 h-4 accent-red-500"
          />
          <Wrench className="w-4 h-4" /> Enable Maintenance Mode (Locks player pages; Offline & Admin stay open)
        </label>
        <input
          name="maintenanceMessage"
          defaultValue={
            initialOps?.maintenanceMessage ||
            "Ludo Royal is receiving a quick royal upgrade. We'll be back in a few minutes!"
          }
          maxLength={260}
          className="w-full rounded-xl bg-royal-900 border border-white/15 px-3 py-2.5 text-sm text-white"
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-bold text-emerald-300">{msg}</p>
        <button
          type="submit"
          disabled={busy}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm"
        >
          {busy ? "Saving..." : "Save Live Ops"}
        </button>
      </div>
    </form>
  );
}
