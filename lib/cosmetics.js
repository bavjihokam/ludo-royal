// Live Cosmetic Theme & Skin Resolver (100% Visual — Zero Gameplay/RNG Impact)

export function getBoardThemeStyles(boardThemeId) {
  if (boardThemeId === "theme_board_midnight") {
    return {
      shellClass: "from-slate-700 via-amber-500 to-slate-900",
      boardBg: "#0F172A",
      cellBg: "#1E293B",
      starCellBg: "#312E81",
      cellStroke: "#334155",
      yardInnerBg: "#0B1120",
      starColor: "#FBBF24",
      label: "Midnight Palace",
    };
  }
  if (boardThemeId === "theme_board_emerald") {
    return {
      shellClass: "from-emerald-400 via-emerald-700 to-amber-600",
      boardBg: "#064E3B",
      cellBg: "#ECFDF5",
      starCellBg: "#FEF08A",
      cellStroke: "#6EE7B7",
      yardInnerBg: "#F0FDF4",
      starColor: "#047857",
      label: "Emerald Velvet",
    };
  }
  return {
    shellClass: "from-gold-400 via-gold-600 to-amber-800",
    boardBg: "#FAF7F0",
    cellBg: "#FFFDF8",
    starCellBg: "#FEF3C7",
    cellStroke: "#CBD5E1",
    yardInnerBg: "#FFFDF8",
    starColor: "#D97706",
    label: "Royal Classic",
  };
}

export function getDiceSkinStyles(diceSkinId, accentHex, canRoll) {
  if (diceSkinId === "skin_dice_obsidian") {
    return {
      background: "linear-gradient(145deg, #1E293B 0%, #0F172A 60%, #020617 100%)",
      border: `3.5px solid ${canRoll ? "#F8C856" : "#475569"}`,
      boxShadow: "0 12px 24px rgba(0,0,0,0.65), inset 0 2px 5px rgba(248,200,86,0.35)",
      pipColor: "#F8C856",
      sixPipColor: "#FDE047",
      pipShadow: "rgba(0,0,0,0.6)",
    };
  }
  if (diceSkinId === "skin_dice_emerald") {
    return {
      background: "linear-gradient(145deg, #10B981 0%, #059669 55%, #064E3B 100%)",
      border: `3.5px solid ${canRoll ? "#A7F3D0" : "#34D399"}`,
      boxShadow: "0 12px 24px rgba(6,78,59,0.55), inset 0 2px 6px rgba(255,255,255,0.45)",
      pipColor: "#ECFDF5",
      sixPipColor: "#FEF08A",
      pipShadow: "rgba(0,0,0,0.3)",
    };
  }
  return {
    background: "linear-gradient(145deg, #FFFFFF 0%, #F3EFE4 65%, #DFD5C0 100%)",
    border: `3.5px solid ${canRoll ? "#F0AE2C" : "#CBD5E1"}`,
    boxShadow: "0 12px 24px rgba(0,0,0,0.5), inset 0 2px 5px rgba(255,255,255,0.95)",
    pipColor: "#1E293B",
    sixPipColor: accentHex || "#E63946",
    pipShadow: "rgba(0,0,0,0.18)",
  };
}

export function getProfileFrameRing(profileFrameId, isVip = false) {
  if (profileFrameId === "frame_gold_laurel") {
    return "ring-2 ring-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]";
  }
  if (isVip) {
    return "ring-2 ring-purple-400 shadow-[0_0_10px_rgba(192,132,252,0.5)]";
  }
  return "";
}
