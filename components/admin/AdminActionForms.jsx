"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  Eye,
  FlaskConical,
  Megaphone,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Trash2,
  Undo2,
} from "lucide-react";
import {
  deleteAdminUserAction,
  deletePaymentOrderAdminAction,
  deleteReportAdminAction,
  deleteRewardAdminAction,
  deleteStoreProductAdminAction,
  deleteTestRoomAdminAction,
  deleteUserAdminAction,
} from "@/actions/delete-actions";
import {
  approveUtrOrderAdminAction,
  broadcastAnnouncementAction,
  createAdminUserAction,
  createStoreProductAdminAction,
  createTestRoomAdminAction,
  refundOrderAdminAction,
  rejectUtrOrderAdminAction,
  resetTestMatchAdminAction,
  restoreUserAdminAction,
  suspendUserAdminAction,
  toggleStoreProductAdminAction,
  updateAdminUserRoleAction,
  updatePlatformSettingsAction,
  updateReportStatusAdminAction,
  updateRewardAdminAction,
} from "@/actions/admin-controls";
import { VALID_ADMIN_ROLES } from "@/lib/admin-rbac";

// 1. Admin Users Management Client
export function AdminUsersClient({ users = [], canManage = false }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState("");

  async function handleSuspend(userId, username) {
    const reason = window.prompt(`Reason for suspending ${username}:`, "Policy violation");
    if (!reason) return;
    setBusyId(userId);
    const res = await suspendUserAdminAction(userId, reason);
    setBusyId(null);
    setMsg(res.ok ? `Suspended ${username}` : res.error);
    router.refresh();
  }

  async function handleRestore(userId, username) {
    if (!window.confirm(`Restore account ${username}?`)) return;
    setBusyId(userId);
    const res = await restoreUserAdminAction(userId);
    setBusyId(null);
    setMsg(res.ok ? `Restored ${username}` : res.error);
    router.refresh();
  }

  async function handleDeleteUser(userId, username) {
    if (!window.confirm(`PERMANENTLY DELETE user "${username}" and all their data? This cannot be undone!`)) return;
    setBusyId(userId);
    const res = await deleteUserAdminAction(userId);
    setBusyId(null);
    setMsg(res.ok ? `Deleted user ${username}` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl bg-gold-500/15 border border-gold-400/40 px-4 py-2.5 text-xs text-gold-200 font-bold">
          {msg}
        </div>
      )}
      <div className="rounded-3xl bg-royal-900 border border-white/10 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-royal-950/80 text-slate-400 uppercase">
            <tr>
              <th className="py-3 px-4">Player</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Game Wallet</th>
              <th className="py-3 px-4">UPI Orders</th>
              <th className="py-3 px-4">Stats</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="py-3 px-4">
                  <p className="font-bold text-white">{u.username}</p>
                  <p className="text-[11px] font-mono text-slate-400">
                    {u.playerId} {u.email ? `• ${u.email}` : "• Guest"}
                  </p>
                </td>
                <td className="py-3 px-4">
                  {u.isBanned ? (
                    <span className="text-red-400 font-bold">
                      Suspended ({u.suspendedReason || "Policy"})
                    </span>
                  ) : u.isOnline ? (
                    <span className="text-emerald-400 font-bold">Online</span>
                  ) : (
                    <span className="text-slate-400">Offline</span>
                  )}
                </td>
                <td className="py-3 px-4 font-bold text-gold-300">{u.demoCoins} coins</td>
                <td className="py-3 px-4 text-sky-300">{u.upiOrdersCount} orders</td>
                <td className="py-3 px-4 text-slate-300">
                  {u.stats.wins}W / {u.stats.matches}M • {u.rewardsClaimed} rewards
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                  {canManage &&
                    (u.isBanned ? (
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => handleRestore(u.id, u.username)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Restore
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === u.id}
                        onClick={() => handleSuspend(u.id, u.username)}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-bold inline-flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Suspend
                      </button>
                    ))}
                  {canManage && (
                    <button
                      type="button"
                      disabled={busyId === u.id}
                      onClick={() => handleDeleteUser(u.id, u.username)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600/25 border border-red-500/40 text-red-300 font-bold inline-flex items-center gap-1"
                      title="Delete User"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 2. Admin Custom Test Rooms Client
export function AdminTestRoomsClient({ testRooms = [] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [playerCount, setPlayerCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    const res = await createTestRoomAdminAction({ name, playerCount });
    setBusy(false);
    if (res.ok) {
      setName("");
      setMsg(`Created TEST MODE Room ${res.roomCode} (${res.matchId})`);
      router.refresh();
    } else {
      setMsg(res.error);
    }
  }

  async function handleReset(matchId) {
    if (!window.confirm("Reset this test room?")) return;
    setBusy(true);
    const res = await resetTestMatchAdminAction(matchId);
    setBusy(false);
    setMsg(res.ok ? "Test room reset!" : res.error);
    router.refresh();
  }

  async function handleDeleteTestRoom(matchId, roomCode) {
    if (!window.confirm(`Delete TEST ROOM ${roomCode || matchId}?`)) return;
    setBusy(true);
    const res = await deleteTestRoomAdminAction(matchId);
    setBusy(false);
    setMsg(res.ok ? `Deleted test room ${roomCode || matchId}` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleCreate}
        className="rounded-3xl bg-royal-900 border border-amber-400/35 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div className="sm:col-span-2 space-y-1">
          <label className="text-xs font-bold text-slate-300">Test Room Label</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Capture & Six Bonus QA"
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3.5 py-2.5 text-xs text-white"
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-300">Players</label>
          <select
            value={playerCount}
            onChange={(e) => setPlayerCount(Number(e.target.value))}
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
          >
            <option value={2}>2 Players</option>
            <option value={3}>3 Players</option>
            <option value={4}>4 Players</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="py-2.5 px-4 rounded-xl bg-amber-400 text-royal-950 font-black text-xs flex items-center justify-center gap-1.5"
        >
          <FlaskConical className="w-4 h-4" />
          {busy ? "Creating..." : "Create Test Room"}
        </button>
      </form>

      {msg && (
        <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5 text-xs text-amber-200 font-bold">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {testRooms.map((r) => (
          <div
            key={r.matchId}
            className="rounded-2xl bg-royal-900 border border-amber-400/25 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500 text-royal-950">
                  TEST MODE
                </span>
                <p className="text-sm font-black text-white mt-1">{r.name}</p>
                <p className="text-[11px] font-mono text-slate-400">
                  Code: {r.roomCode} • Match: {r.matchId}
                </p>
              </div>
              <span className="text-xs font-bold uppercase text-emerald-300">{r.status}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/dice-testing"
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-200 text-xs font-bold"
              >
                Dice Control
              </Link>
              <Link
                href={`/admin/matches/${r.matchId}`}
                className="px-3 py-1.5 rounded-xl bg-cyan-500/20 text-cyan-200 text-xs font-bold flex items-center gap-1"
              >
                <Eye className="w-3.5 h-3.5" />
                Watch Live
              </Link>
              <button
                type="button"
                onClick={() => handleReset(r.matchId)}
                className="px-3 py-1.5 rounded-xl bg-royal-800 text-slate-200 text-xs font-bold flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDeleteTestRoom(r.matchId, r.roomCode)}
                className="px-3 py-1.5 rounded-xl bg-red-600/25 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 3. Admin Payments, UTR Approvals & Refunds Client
export function AdminPaymentsClient({ orders = [], canRefund = false }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState("");

  async function handleApprove(orderId, utrNumber) {
    if (!window.confirm(`Approve payment ${orderId}${utrNumber ? ` (UTR: ${utrNumber})` : ""}?`))
      return;
    setBusyId(orderId);
    const res = await approveUtrOrderAdminAction(orderId);
    setBusyId(null);
    setMsg(res.ok ? `Approved & verified ${orderId}! Item unlocked.` : res.error);
    router.refresh();
  }

  async function handleReject(orderId) {
    const reason = window.prompt(`Reason for rejecting ${orderId}:`, "UTR not received in bank");
    if (!reason) return;
    setBusyId(orderId);
    const res = await rejectUtrOrderAdminAction(orderId, reason);
    setBusyId(null);
    setMsg(res.ok ? `Rejected order ${orderId}.` : res.error);
    router.refresh();
  }

  async function handleRefund(orderId) {
    const reason = window.prompt(`Enter refund reason for order ${orderId}:`, "Customer request");
    if (!reason) return;
    setBusyId(orderId);
    const res = await refundOrderAdminAction(orderId, reason);
    setBusyId(null);
    setMsg(res.ok ? `Refunded ${orderId} (Ref: ${res.refundId})` : res.error);
    router.refresh();
  }

  async function handleDeleteOrder(orderId) {
    if (!window.confirm(`Permanently delete payment order ${orderId}?`)) return;
    setBusyId(orderId);
    const res = await deletePaymentOrderAdminAction(orderId);
    setBusyId(null);
    setMsg(res.ok ? `Deleted order ${orderId}.` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl bg-gold-500/15 border border-gold-400/40 px-4 py-2.5 text-xs text-gold-200 font-bold">
          {msg}
        </div>
      )}
      <div className="rounded-3xl bg-royal-900 border border-white/10 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-royal-950/80 text-slate-400 uppercase">
            <tr>
              <th className="py-3 px-4">Order ID</th>
              <th className="py-3 px-4">Player</th>
              <th className="py-3 px-4">Product</th>
              <th className="py-3 px-4">UTR / Ref</th>
              <th className="py-3 px-4">Amount</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {orders.map((o) => (
              <tr key={o.orderId}>
                <td className="py-3 px-4 font-mono text-gold-300">{o.orderId}</td>
                <td className="py-3 px-4 text-white font-bold">{o.username}</td>
                <td className="py-3 px-4 text-slate-300">{o.productName}</td>
                <td className="py-3 px-4 font-mono text-sky-300">{o.utrNumber || "—"}</td>
                <td className="py-3 px-4 font-black text-white">₹{o.amountInr}</td>
                <td className="py-3 px-4 uppercase font-black">
                  <span
                    className={
                      o.status === "verified"
                        ? "text-emerald-300"
                        : o.status === "utr_submitted"
                          ? "text-sky-300"
                          : o.status === "refunded"
                            ? "text-amber-300"
                            : o.status === "failed"
                              ? "text-red-400"
                              : "text-slate-400"
                    }
                  >
                    {o.status.replace("_", " ")}
                  </span>
                </td>
                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                  {canRefund && ["pending", "utr_submitted"].includes(o.status) && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === o.orderId}
                        onClick={() => handleApprove(o.orderId, o.utrNumber)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 text-royal-950 font-black inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === o.orderId}
                        onClick={() => handleReject(o.orderId)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {canRefund && o.status === "verified" && (
                    <button
                      type="button"
                      disabled={busyId === o.orderId}
                      onClick={() => handleRefund(o.orderId)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 font-bold inline-flex items-center gap-1"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Refund
                    </button>
                  )}
                  {canRefund && (
                    <button
                      type="button"
                      disabled={busyId === o.orderId}
                      onClick={() => handleDeleteOrder(o.orderId)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600/25 border border-red-500/40 text-red-300 font-bold inline-flex items-center gap-1"
                      title="Delete Order"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// 4. Admin Rewards Config Client
export function AdminRewardsClient({ rewards = [], canManage = false }) {
  const router = useRouter();
  const [values, setValues] = useState(
    Object.fromEntries(rewards.map((r) => [r.rewardKey, { coins: r.coins, active: r.active }]))
  );
  const [msg, setMsg] = useState("");

  async function save(rewardKey) {
    const v = values[rewardKey];
    const res = await updateRewardAdminAction({ rewardKey, coins: v.coins, active: v.active });
    setMsg(res.ok ? `Saved ${rewardKey}` : res.error);
    router.refresh();
  }

  async function handleDeleteReward(rewardKey, title) {
    if (!window.confirm(`Delete reward "${title}" (${rewardKey})?`)) return;
    const res = await deleteRewardAdminAction(rewardKey);
    setMsg(res.ok ? `Deleted reward ${rewardKey}` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2 text-xs text-emerald-200 font-bold">
          {msg}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {rewards.map((r) => {
          const cur = values[r.rewardKey] || { coins: r.coins, active: r.active };
          return (
            <div
              key={r.rewardKey}
              className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-black text-white">{r.title}</p>
                <p className="text-[11px] text-slate-400">
                  {r.type.toUpperCase()} {r.day ? `• Day ${r.day}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <input
                  type="number"
                  min={0}
                  disabled={!canManage}
                  value={cur.coins}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [r.rewardKey]: { ...cur, coins: Number(e.target.value) },
                    }))
                  }
                  className="w-20 rounded-lg bg-royal-950 border border-white/15 px-2 py-1.5 text-xs text-gold-300 font-bold"
                />
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={cur.active}
                  onChange={(e) =>
                    setValues((prev) => ({
                      ...prev,
                      [r.rewardKey]: { ...cur, active: e.target.checked },
                    }))
                  }
                  className="accent-emerald-400"
                />
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => save(r.rewardKey)}
                      className="px-2.5 py-1.5 rounded-lg bg-gold-400 text-royal-950 font-black text-xs"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReward(r.rewardKey, r.title)}
                      className="p-1.5 rounded-lg bg-red-600/25 border border-red-500/40 text-red-300"
                      title="Delete Reward"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 5. Admin Store Catalog Client
export function AdminStoreClient({ products = [], canManage = false }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await createStoreProductAdminAction(fd);
    setMsg(res.ok ? "Cosmetic product added!" : res.error);
    if (res.ok) e.currentTarget.reset();
    router.refresh();
  }

  async function handleToggle(productId, active) {
    const res = await toggleStoreProductAdminAction(productId, !active);
    setMsg(res.ok ? "Updated product status." : res.error);
    router.refresh();
  }

  async function handleDeleteProduct(productId, name) {
    if (!window.confirm(`Delete store product "${name}"?`)) return;
    const res = await deleteStoreProductAdminAction(productId);
    setMsg(res.ok ? `Deleted product "${name}".` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {msg && (
        <div className="rounded-xl bg-gold-500/15 border border-gold-400/40 px-4 py-2 text-xs text-gold-200 font-bold">
          {msg}
        </div>
      )}

      {canManage && (
        <form
          onSubmit={handleCreate}
          className="rounded-3xl bg-royal-900 border border-purple-400/30 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
        >
          <input
            name="name"
            required
            placeholder="Product Name"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          />
          <select
            name="category"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          >
            <option value="token_skin">Token Skin</option>
            <option value="dice_skin">Dice Skin</option>
            <option value="board_theme">Board Theme</option>
            <option value="avatar">Avatar</option>
            <option value="profile_frame">Profile Frame</option>
            <option value="animation">Animation</option>
            <option value="subscription">VIP Subscription</option>
          </select>
          <input
            name="priceInr"
            type="number"
            min={1}
            defaultValue={49}
            required
            placeholder="Price ₹"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          />
          <input
            name="description"
            required
            placeholder="Short cosmetic description"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
          />
          <button
            type="submit"
            className="py-2 px-4 rounded-xl bg-purple-500 text-white font-black text-xs flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {products.map((p) => (
          <div
            key={p.productId}
            className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-bold text-white">
                {p.previewData?.badge || "✨"} {p.name} — ₹{p.priceInr}
              </p>
              <p className="text-[11px] text-slate-400">
                {p.category} • {p.active ? "Active" : "Disabled"}
              </p>
            </div>
            {canManage && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggle(p.productId, p.active)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                    p.active ? "bg-amber-500/20 text-amber-200" : "bg-emerald-500/20 text-emerald-300"
                  }`}
                >
                  {p.active ? "Disable" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteProduct(p.productId, p.name)}
                  className="p-1.5 rounded-lg bg-red-600/25 border border-red-500/40 text-red-300"
                  title="Delete Product"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// 6. Admin Reports Client
export function AdminReportsClient({ reports = [], canManage = false }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");

  async function update(id, status) {
    const res = await updateReportStatusAdminAction(id, status, `Marked ${status}`);
    setMsg(res.ok ? `Report updated to ${status}` : res.error);
    router.refresh();
  }

  async function handleDeleteReport(id) {
    if (!window.confirm("Delete this report permanently?")) return;
    const res = await deleteReportAdminAction(id);
    setMsg(res.ok ? "Report deleted." : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2 text-xs text-emerald-200 font-bold">
          {msg}
        </div>
      )}
      {reports.length === 0 ? (
        <p className="text-xs text-slate-400">No player reports or anti-cheat alerts yet.</p>
      ) : (
        reports.map((r) => (
          <div
            key={r.id}
            className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-white">
                <span className="uppercase text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 mr-2">
                  {r.source}
                </span>
                {r.reporterUsername} → {r.reportedUsername || "General"}{" "}
                <span className="text-gold-300 uppercase ml-1">[{r.status}]</span>
              </p>
              <p className="text-xs text-slate-300">{r.reason}</p>
              {r.matchId && (
                <Link
                  href={`/admin/matches/${r.matchId}`}
                  className="text-[11px] font-mono text-cyan-300 hover:underline"
                >
                  Inspect Match {r.matchId} →
                </Link>
              )}
            </div>
            {canManage && (
              <div className="flex items-center gap-2">
                {r.status === "open" && (
                  <>
                    <button
                      type="button"
                      onClick={() => update(r.id, "resolved")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => update(r.id, "dismissed")}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 text-slate-200 text-xs font-bold"
                    >
                      Dismiss
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteReport(r.id)}
                  className="p-1.5 rounded-lg bg-red-600/25 border border-red-500/40 text-red-300"
                  title="Delete Report"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// 7. Admin Roles & Accounts Client
export function AdminRolesClient({ admins = [], currentAdminId }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const res = await createAdminUserAction(fd);
    setMsg(res.ok ? "Administrator account created!" : res.error);
    if (res.ok) e.currentTarget.reset();
    router.refresh();
  }

  async function handleRoleChange(adminId, roleKey) {
    const res = await updateAdminUserRoleAction(adminId, roleKey);
    setMsg(res.ok ? `Role updated to ${roleKey}` : res.error);
    router.refresh();
  }

  async function handleDeleteAdmin(adminId, username) {
    if (!window.confirm(`Delete administrator account "${username}"?`)) return;
    const res = await deleteAdminUserAction(adminId);
    setMsg(res.ok ? `Deleted admin ${username}` : res.error);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {msg && (
        <div className="rounded-xl bg-gold-500/15 border border-gold-400/40 px-4 py-2 text-xs text-gold-200 font-bold">
          {msg}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="rounded-3xl bg-royal-900 border border-gold-400/35 p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
      >
        <input
          name="username"
          required
          placeholder="Admin Username"
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        />
        <input
          name="email"
          type="email"
          required
          placeholder="admin@email.com"
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        />
        <input
          name="password"
          type="password"
          required
          minLength={6}
          placeholder="Password"
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        />
        <select
          name="roleKey"
          className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs text-white"
        >
          {VALID_ADMIN_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="py-2 px-4 rounded-xl bg-gold-400 text-royal-950 font-black text-xs flex items-center justify-center gap-1"
        >
          <Shield className="w-4 h-4" />
          Add Admin
        </button>
      </form>

      <div className="space-y-2.5">
        {admins.map((a) => (
          <div
            key={a.id}
            className="rounded-2xl bg-royal-900 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="text-sm font-bold text-white">{a.username}</p>
              <p className="text-xs text-slate-400">{a.email}</p>
            </div>
            <div className="flex items-center gap-2">
              <select
                disabled={a.id === currentAdminId}
                value={a.roleKey}
                onChange={(e) => handleRoleChange(a.id, e.target.value)}
                className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2 text-xs font-bold text-gold-300"
              >
                {VALID_ADMIN_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              {a.id !== currentAdminId && (
                <button
                  type="button"
                  onClick={() => handleDeleteAdmin(a.id, a.username)}
                  className="p-2 rounded-xl bg-red-600/25 border border-red-500/40 text-red-300"
                  title="Delete Admin"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// 8. Admin Platform Settings & Broadcast Client
export function AdminSettingsClient({ settings }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");

  async function saveSettings(e) {
    e.preventDefault();
    const res = await updatePlatformSettingsAction(new FormData(e.currentTarget));
    setMsg(res.ok ? "Platform settings saved!" : res.error);
    router.refresh();
  }

  async function sendBroadcast(e) {
    e.preventDefault();
    const res = await broadcastAnnouncementAction(new FormData(e.currentTarget));
    setMsg(res.ok ? `Broadcast sent to ${res.count} players!` : res.error);
    if (res.ok) e.currentTarget.reset();
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5 text-xs text-emerald-200 font-bold">
          {msg}
        </div>
      )}

      <form
        onSubmit={saveSettings}
        className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-4"
      >
        <h2 className="text-base font-black text-white">Gateway & Maintenance Configuration</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-300">UPI Payment Provider</label>
            <select
              name="paymentProvider"
              defaultValue={settings.paymentProvider || "upi_direct"}
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
            >
              <option value="upi_direct">Direct UPI (Scannable QR + Copy ID + 12-Digit UTR Approval)</option>
              <option value="upi_sandbox">UPI Sandbox (QR + UTR + Instant Webhook Test)</option>
              <option value="razorpay">Razorpay UPI (Requires Env Keys)</option>
              <option value="cashfree">Cashfree UPI (Requires Env Keys)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-300">Merchant UPI VPA</label>
            <input
              name="upiVpa"
              defaultValue={settings.upiVpa || "ludoroyal@upi"}
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-300">Merchant Name</label>
            <input
              name="upiMerchantName"
              defaultValue={settings.upiMerchantName || "Ludo Royal Store"}
              className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-amber-200">
          <input
            type="checkbox"
            name="maintenanceMode"
            defaultChecked={Boolean(settings.maintenanceMode)}
            className="accent-amber-400"
          />
          Enable Maintenance Announcement Banner
        </label>

        <input
          name="maintenanceMessage"
          defaultValue={settings.maintenanceMessage || ""}
          placeholder="Maintenance banner message..."
          className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
        />

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-gold-400 text-royal-950 font-black text-xs flex items-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          Save Settings
        </button>
      </form>

      <form
        onSubmit={sendBroadcast}
        className="rounded-3xl bg-royal-900 border border-blue-400/30 p-5 space-y-3"
      >
        <h2 className="text-base font-black text-white flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-blue-400" />
          Broadcast Admin / Maintenance Notification
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            name="title"
            required
            placeholder="Announcement Title"
            className="sm:col-span-2 rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
          />
          <select
            name="type"
            className="rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
          >
            <option value="admin_announcement">Admin Announcement</option>
            <option value="maintenance">Maintenance Notice</option>
          </select>
        </div>
        <textarea
          name="body"
          required
          rows={2}
          placeholder="Message to send to all active players..."
          className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-blue-500 text-white font-black text-xs"
        >
          Send Broadcast Now
        </button>
      </form>
    </div>
  );
}
