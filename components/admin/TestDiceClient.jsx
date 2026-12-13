"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Dices, Eye, Play, RotateCcw, ShieldCheck } from "lucide-react";
import LudoBoard from "@/components/board/LudoBoard";
import {
  executeTestMatchAction,
  resetTestMatchAdminAction,
  setTestRoomDiceAdminAction,
} from "@/actions/admin-controls";

export default function TestDiceClient({ testMatches = [], testDiceLogs = [] }) {
  const router = useRouter();
  const [selectedMatchId, setSelectedMatchId] = useState(testMatches[0]?.matchId || "");
  const [selectedPlayerId, setSelectedPlayerId] = useState("");
  const [diceValue, setDiceValue] = useState(6);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const currentMatch = testMatches.find((m) => m.matchId === selectedMatchId) || null;
  const activeState = currentMatch?.gameState || null;

  async function handleSetTestDice(e) {
    e.preventDefault();
    if (!selectedMatchId) return;
    if (!confirmed) {
      setFeedback({ type: "err", text: "Please check the explicit confirmation box first." });
      return;
    }
    setBusy(true);
    setFeedback({ type: "", text: "" });
    const res = await setTestRoomDiceAdminAction({
      matchId: selectedMatchId,
      targetUserId: selectedPlayerId || null,
      diceValue,
      confirmed: true,
    });
    setBusy(false);
    if (res.ok) {
      setConfirmed(false);
      setFeedback({
        type: "ok",
        text: `Test dice=${diceValue} queued for ${selectedMatchId} (audit logged).`,
      });
      router.refresh();
    } else {
      setFeedback({ type: "err", text: res.error || "Failed to set test dice." });
    }
  }

  async function handleStep(actionType, tokenIndex = 0) {
    if (!selectedMatchId) return;
    setBusy(true);
    const res = await executeTestMatchAction({ matchId: selectedMatchId, actionType, tokenIndex });
    setBusy(false);
    if (res.ok) {
      setFeedback({ type: "ok", text: `Executed ${actionType} in test room.` });
      router.refresh();
    } else {
      setFeedback({ type: "err", text: res.error || "Step failed." });
    }
  }

  async function handleReset() {
    if (!selectedMatchId) return;
    if (!window.confirm("Reset this TEST MODE match back to starting positions?")) return;
    setBusy(true);
    const res = await resetTestMatchAdminAction(selectedMatchId);
    setBusy(false);
    if (res.ok) {
      setFeedback({ type: "ok", text: "Test match reset cleanly!" });
      router.refresh();
    } else {
      setFeedback({ type: "err", text: res.error });
    }
  }

  return (
    <div className="space-y-6">
      {/* Strict Public Fairness Notice */}
      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-4 flex items-start gap-3 text-xs text-emerald-100">
        <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
        <div>
          <p className="font-extrabold text-white">Public Match Fairness Lock Active</p>
          <p>
            This screen can ONLY target designated <strong>TEST MODE</strong> rooms (clearly marked
            to all participants, zero competitive rankings or rewards). Public matches use
            cryptographically secure server RNG (`crypto.randomInt`) and reject any override at the
            engine level.
          </p>
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-bold border ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
              : "bg-red-500/15 border-red-400/40 text-red-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {testMatches.length === 0 ? (
        <div className="rounded-3xl bg-royal-900 border border-white/10 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-white">No active TEST MODE rooms found.</p>
          <Link
            href="/admin/test-rooms"
            className="inline-block px-5 py-2.5 rounded-xl bg-gold-400 text-royal-950 font-black text-xs"
          >
            Create a Test Room First →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[440px_1fr] gap-5 items-start">
          {/* Control Form */}
          <div className="space-y-4">
            <form
              onSubmit={handleSetTestDice}
              className="rounded-3xl bg-royal-900 border border-amber-400/40 p-5 space-y-4 shadow-royal"
            >
              <h2 className="text-base font-black text-amber-300 flex items-center gap-2">
                <Dices className="w-5 h-5" />
                Set Test Dice Result (1–6)
              </h2>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Select Test Room</label>
                <select
                  value={selectedMatchId}
                  onChange={(e) => {
                    setSelectedMatchId(e.target.value);
                    setSelectedPlayerId("");
                  }}
                  className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
                >
                  {testMatches.map((m) => (
                    <option key={m.matchId} value={m.matchId}>
                      [{m.roomCode}] {m.matchId} ({m.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">
                  Select Player (or Next Active Turn)
                </label>
                <select
                  value={selectedPlayerId}
                  onChange={(e) => setSelectedPlayerId(e.target.value)}
                  className="w-full rounded-xl bg-royal-950 border border-white/15 px-3 py-2.5 text-xs text-white"
                >
                  <option value="">Any / Current Active Turn Player</option>
                  {(activeState?.players || []).map((p) => (
                    <option key={p.userId} value={p.userId}>
                      {p.username} ({p.color.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">Dice Result (1–6)</label>
                <div className="grid grid-cols-6 gap-2">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setDiceValue(n)}
                      className={`py-3 rounded-xl font-black text-base border transition ${
                        diceValue === n
                          ? "bg-amber-400 text-royal-950 border-amber-200 scale-105"
                          : "bg-royal-800 border-white/10 text-white"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-royal-950 border border-amber-400/30 cursor-pointer text-xs text-amber-100">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 accent-amber-400"
                />
                <span>
                  I confirm this is a <strong>TEST MODE</strong> room and authorize logging this
                  test dice result in the immutable audit log.
                </span>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-gold-500 text-royal-950 font-black text-sm flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? "Applying..." : `Set Test Result (${diceValue})`}
              </button>
            </form>

            {/* Scenario Stepper & Reset */}
            {activeState && (
              <div className="rounded-3xl bg-royal-900 border border-white/10 p-5 space-y-3">
                <p className="text-xs font-extrabold uppercase text-gold-300">
                  QA Scenario Stepper (Phase: {activeState.phase})
                </p>
                <p className="text-xs text-slate-300">
                  Queued Test Dice:{" "}
                  <strong className="text-amber-300">
                    {activeState.queuedTestDice?.value ?? "None (Random)"}
                  </strong>{" "}
                  • Active: <strong>{activeState.players[activeState.turnIndex]?.username}</strong>
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeState.phase === "ROLL" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStep("roll")}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-royal-950 font-black text-xs flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Roll Dice Now
                    </button>
                  )}
                  {activeState.phase === "MOVE" &&
                    (activeState.validMoves || []).map((tIdx) => (
                      <button
                        key={tIdx}
                        type="button"
                        disabled={busy}
                        onClick={() => handleStep("move", tIdx)}
                        className="px-3.5 py-2 rounded-xl bg-indigo-500 text-white font-bold text-xs"
                      >
                        Move Token #{tIdx + 1}
                      </button>
                    ))}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleReset}
                    className="px-3.5 py-2 rounded-xl bg-red-500/20 border border-red-400/30 text-red-200 font-bold text-xs flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Test Game
                  </button>
                  <Link
                    href={`/admin/matches/${selectedMatchId}`}
                    className="px-3.5 py-2 rounded-xl bg-royal-800 border border-white/10 text-cyan-300 font-bold text-xs flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Watch Live
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Live Board Preview + Test Dice History */}
          <div className="space-y-4">
            {activeState && <LudoBoard gameState={activeState} canSelectToken={false} />}

            <section className="rounded-3xl bg-royal-900 border border-white/10 p-4 space-y-2.5">
              <h3 className="text-xs uppercase tracking-widest font-black text-gold-300">
                Test Room Dice History ({testDiceLogs.length})
              </h3>
              <div className="max-h-56 overflow-y-auto space-y-1.5 text-xs">
                {testDiceLogs.length === 0 ? (
                  <p className="text-slate-500">No test dice rolls recorded yet.</p>
                ) : (
                  testDiceLogs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl bg-royal-950/70 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span>
                        <strong className="font-mono text-gold-300">{l.matchId}</strong> •{" "}
                        {l.username} rolled <strong className="text-white">{l.diceValue}</strong>
                      </span>
                      <span className="text-[10px] font-mono text-amber-300">
                        {l.rngSource} {l.setByAdminUsername ? `by ${l.setByAdminUsername}` : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
