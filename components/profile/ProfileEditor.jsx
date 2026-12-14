"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Save } from "lucide-react";
import AvatarBadge from "@/components/common/AvatarBadge";
import { AVATARS } from "@/lib/validation";
import { INDIAN_STATES, formatStateBadge } from "@/lib/indian-states";
import { updateProfileAction } from "@/actions/auth";
import { soundManager } from "@/lib/sound";

export default function ProfileEditor({ user }) {
  const router = useRouter();
  const [username, setUsername] = useState(user.username);
  const [avatar, setAvatar] = useState(user.avatar || "crown");
  const [stateCode, setStateCode] = useState(user.stateCode || "");
  const [bio, setBio] = useState(user.bio || "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });
  const [copied, setCopied] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    soundManager.play("click");
    setSaving(true);
    setFeedback({ type: "", text: "" });
    const fd = new FormData();
    fd.set("username", username);
    fd.set("avatar", avatar);
    fd.set("stateCode", stateCode);
    fd.set("bio", bio);
    const res = await updateProfileAction(fd);
    setSaving(false);
    if (res.ok) {
      setFeedback({ type: "ok", text: "Profile updated successfully!" });
      router.refresh();
    } else {
      setFeedback({ type: "err", text: res.error || "Update failed." });
    }
  }

  async function copyPlayerId() {
    try {
      await navigator.clipboard.writeText(user.playerId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="rounded-3xl bg-royal-900 border border-white/10 p-5 sm:p-6 space-y-6 shadow-royal"
    >
      <div className="flex flex-col sm:flex-row items-center gap-4 border-b border-white/10 pb-5">
        <AvatarBadge avatar={avatar} size="xl" online={true} />
        <div className="text-center sm:text-left space-y-1">
          <h2 className="text-xl font-black text-white flex items-center justify-center sm:justify-start gap-2">
            <span>{user.username}</span>
            {formatStateBadge(stateCode) && (
              <span className="text-xs px-2 py-0.5 rounded-lg bg-gold-500/20 border border-gold-400/40 text-gold-300 font-black">
                {formatStateBadge(stateCode)}
              </span>
            )}
          </h2>
          {bio && <p className="text-xs text-slate-300 italic">&ldquo;{bio}&rdquo;</p>}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-royal-950 border border-gold-400/30">
            <span className="text-xs font-mono font-bold text-gold-300">{user.playerId}</span>
            <button type="button" onClick={copyPlayerId} className="text-slate-400 hover:text-white">
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {user.isGuest ? "Guest Account" : user.email} • Role:{" "}
            <span className="uppercase text-gold-300 font-bold">{user.role}</span>
          </p>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-xs uppercase tracking-wider font-bold text-slate-300 block">
            Display Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            minLength={3}
            maxLength={20}
            required
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs uppercase tracking-wider font-bold text-slate-300 block">
            State / Region Badge
          </label>
          <select
            value={stateCode}
            onChange={(e) => setStateCode(e.target.value)}
            className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st.code || "none"} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs uppercase tracking-wider font-bold text-slate-300 block">
          Royal Bio / Tagline (optional)
        </label>
        <input
          type="text"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={80}
          placeholder="e.g. Undefeated Ludo King from Jaipur! 👑"
          className="w-full rounded-xl bg-royal-950 border border-white/15 px-4 py-3 text-sm text-white focus:outline-none focus:border-gold-400"
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs uppercase tracking-wider font-bold text-slate-300 block">
          Choose Royal Avatar
        </label>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {AVATARS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundManager.play("click");
                setAvatar(item.id);
              }}
              className={`min-w-0 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border flex flex-col items-center gap-1 overflow-hidden transition ${
                avatar === item.id
                  ? "bg-gold-500/20 border-gold-400 scale-105"
                  : "bg-royal-800/60 border-white/10 hover:bg-royal-800"
              }`}
            >
              <span className="text-xl sm:text-2xl">{item.emoji}</span>
              <span className="text-[10px] text-slate-300 truncate w-full text-center">
                {item.label.split(" ")[0]}
              </span>
            </button>
          ))}
        </div>
      </div>

      {feedback.text && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
              : "bg-red-500/15 border-red-400/40 text-red-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-gold-400 to-gold-600 text-royal-950 font-black text-sm shadow-gold flex items-center justify-center gap-2 active:scale-95 transition"
      >
        <Save className="w-4 h-4" />
        {saving ? "Saving..." : "Save Profile Changes"}
      </button>
    </form>
  );
}
