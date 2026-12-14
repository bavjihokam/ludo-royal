"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Power, Ticket, Trash2 } from "lucide-react";
import {
  createPromoCodeAction,
  deletePromoCodeAction,
  togglePromoCodeAction,
} from "@/actions/promos";

export default function AdminPromosClient({ initialPromos }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setStatus("");
    const fd = new FormData(e.currentTarget);
    const res = await createPromoCodeAction(fd);
    setBusy(false);
    if (res.ok) {
      e.currentTarget.reset();
      setStatus(res.message || "Created!");
      router.refresh();
    } else {
      setStatus(res.error || "Failed.");
    }
  }

  async function handleToggle(id, active) {
    await togglePromoCodeAction(id, !active);
    router.refresh();
  }

  async function handleDelete(id, code) {
    if (!window.confirm(`Delete promo code ${code}?`)) return;
    await deletePromoCodeAction(id);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-royal-900 border border-gold-400/30 p-5 space-y-4"
      >
        <h2 className="text-base font-black text-gold-300 flex items-center gap-2">
          <Ticket className="w-5 h-5" /> Create New Promo / Gift Code
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            name="code"
            required
            placeholder="Code (e.g. DIWALI1000)"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm font-mono uppercase text-white"
          />
          <input
            name="coins"
            type="number"
            min={10}
            max={100000}
            defaultValue={500}
            required
            placeholder="Coins"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
          />
          <input
            name="maxUses"
            type="number"
            min={1}
            max={100000}
            defaultValue={100}
            required
            placeholder="Max Uses"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
          />
          <input
            name="expiresAt"
            type="date"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
          />
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <input
            name="note"
            placeholder="Campaign note (e.g. YouTube Launch Giveaway)"
            className="flex-1 min-w-[200px] rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-gold-500 text-royal-950 font-black text-sm"
          >
            {busy ? "Creating..." : "+ Create Promo Code"}
          </button>
        </div>
        {status && <p className="text-xs font-bold text-emerald-300">{status}</p>}
      </form>

      <div className="rounded-2xl bg-royal-900 border border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-royal-950 text-slate-400 uppercase">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Coins</th>
                <th className="px-4 py-3">Redemptions</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {initialPromos.map((p) => (
                <tr key={p.id} className="hover:bg-white/5">
                  <td className="px-4 py-3 font-mono font-black text-gold-300">{p.code}</td>
                  <td className="px-4 py-3 font-bold text-white">🪙 {p.coins}</td>
                  <td className="px-4 py-3 text-slate-200">
                    {p.usedCount} / {p.maxUses}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        p.active
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {p.active ? "Active" : "Paused"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{p.note || "—"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggle(p.id, p.active)}
                        className="p-2 rounded-lg bg-royal-800 hover:bg-royal-700 text-slate-200"
                        title={p.active ? "Disable" : "Enable"}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id, p.code)}
                        className="p-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
