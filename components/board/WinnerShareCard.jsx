"use client";

import { useState } from "react";
import { Download, Share2 } from "lucide-react";

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function WinnerShareCard({
  winnerName = "Champion",
  mode = "Online Royal",
  captures = 0,
  tokensHome = 4,
  referralCode = "",
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function renderCardBlob() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");

    // Royal deep gradient backdrop
    const bg = ctx.createLinearGradient(0, 0, 1080, 1080);
    bg.addColorStop(0, "#090E26");
    bg.addColorStop(0.5, "#171F4A");
    bg.addColorStop(1, "#0B102B");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle radial gold glow
    const glow = ctx.createRadialGradient(540, 360, 40, 540, 360, 480);
    glow.addColorStop(0, "rgba(250, 204, 21, 0.32)");
    glow.addColorStop(1, "rgba(250, 204, 21, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1080, 1080);

    // Gold frame
    drawRoundedRect(ctx, 48, 48, 984, 984, 48);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#FACC15";
    ctx.stroke();

    // Header
    ctx.textAlign = "center";
    ctx.fillStyle = "#FDE047";
    ctx.font = "900 54px sans-serif";
    ctx.fillText("👑 LUDO ROYAL 👑", 540, 165);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "700 28px sans-serif";
    ctx.fillText("OFFICIAL VICTORY CARD", 540, 215);

    // Trophy circle
    ctx.beginPath();
    ctx.arc(540, 385, 115, 0, Math.PI * 2);
    const goldCircle = ctx.createLinearGradient(425, 270, 655, 500);
    goldCircle.addColorStop(0, "#FEF08A");
    goldCircle.addColorStop(1, "#D97706");
    ctx.fillStyle = goldCircle;
    ctx.fill();

    ctx.font = "110px sans-serif";
    ctx.fillText("🏆", 540, 422);

    // Winner Name
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "900 68px sans-serif";
    ctx.fillText(String(winnerName).slice(0, 18), 540, 590);

    ctx.fillStyle = "#FDE047";
    ctx.font = "800 34px sans-serif";
    ctx.fillText("ROYAL CHAMPION!", 540, 646);

    // Stats box
    drawRoundedRect(ctx, 130, 695, 820, 155, 28);
    ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
    ctx.stroke();

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "800 34px sans-serif";
    ctx.fillText(`🎮 ${mode}   •   🏠 ${tokensHome} Home   •   ⚔️ ${captures} Cuts`, 540, 785);

    // Footer & Invite Code
    const inviteLine = referralCode
      ? `Join me on Ludo Royal • Code: ${referralCode}`
      : "Play free online at ludo-royal-blue.vercel.app";
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "700 28px sans-serif";
    ctx.fillText(inviteLine, 540, 935);

    ctx.fillStyle = "#FACC15";
    ctx.font = "700 24px sans-serif";
    ctx.fillText("ludo-royal-blue.vercel.app", 540, 982);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  async function handleShare(modeAction) {
    setBusy(true);
    setStatus("");
    try {
      const blob = await renderCardBlob();
      if (!blob) throw new Error("Could not generate card");
      const file = new File([blob], "ludo-royal-victory.png", { type: "image/png" });
      const origin = typeof window !== "undefined" ? window.location.origin : "https://ludo-royal-blue.vercel.app";
      const inviteUrl = referralCode ? `${origin}/register?ref=${encodeURIComponent(referralCode)}` : origin;
      const shareText = `🏆 I just won on LUDO ROYAL! (${mode}, ⚔️ ${captures} captures)\nChallenge me here: ${inviteUrl}`;

      if (modeAction === "share" && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "Ludo Royal Champion!",
          text: shareText,
          files: [file],
        });
        setStatus("Shared!");
      } else if (modeAction === "whatsapp") {
        window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank", "noopener");
        setStatus("Opening WhatsApp...");
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "ludo-royal-victory.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setStatus("Victory card saved!");
      }
    } catch {
      setStatus("Card ready — tap Save PNG!");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => handleShare("share")}
          className="py-2.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Share2 className="w-3.5 h-3.5" />
          Share Win Card
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleShare("download")}
          className="py-2.5 px-3 rounded-xl bg-purple-600/25 hover:bg-purple-600/35 border border-purple-400/40 text-purple-200 font-extrabold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
        >
          <Download className="w-3.5 h-3.5" />
          Save PNG
        </button>
      </div>
      {status && <p className="text-[11px] text-emerald-300 font-bold">{status}</p>}
    </div>
  );
}
