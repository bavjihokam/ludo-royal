// Exact 15x15 Classic Ludo Board Rules & Geometry (JavaScript Only)

export const COLORS = ["red", "green", "yellow", "blue"];

export const COLOR_THEMES = {
  red: {
    name: "Crimson",
    label: "Red",
    hex: "#E63946",
    dark: "#9B1B26",
    light: "#FCA5A5",
    soft: "#FEE2E2",
    ring: "ring-red-400",
    bg: "bg-red-600",
    text: "text-red-400",
  },
  green: {
    name: "Emerald",
    label: "Green",
    hex: "#16A34A",
    dark: "#0F6E32",
    light: "#86EFAC",
    soft: "#DCFCE7",
    ring: "ring-emerald-400",
    bg: "bg-emerald-600",
    text: "text-emerald-400",
  },
  yellow: {
    name: "Imperial",
    label: "Yellow",
    hex: "#F59E0B",
    dark: "#B45309",
    light: "#FDE68A",
    soft: "#FEF3C7",
    ring: "ring-amber-400",
    bg: "bg-amber-500",
    text: "text-amber-300",
  },
  blue: {
    name: "Sapphire",
    label: "Blue",
    hex: "#2563EB",
    dark: "#1E40AF",
    light: "#93C5FD",
    soft: "#DBEAFE",
    ring: "ring-blue-400",
    bg: "bg-blue-600",
    text: "text-blue-400",
  },
};

// Clockwise 52-cell outer loop as [row, col] on a 15x15 grid (0..14)
export const MAIN_TRACK = [
  // Red leg (0..4) -> up col 6 (5..10) -> top turn (11..12)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  // Green leg (13..17) -> right row 6 (18..23) -> right turn (24..25)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  // Yellow leg (26..30) -> down col 8 (31..36) -> bottom turn (37..38)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  // Blue leg (39..43) -> left row 8 (44..49) -> left turn (50..51)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

// Each color's starting index on MAIN_TRACK (pos === 0)
export const START_INDEX = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

// 8 classic safe cells on MAIN_TRACK: 4 start squares + 4 star squares
export const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_TRACK_INDICES = new Set([8, 21, 34, 47]);
// 6 Mystery Power-Up cells used ONLY in optional Magic Ludo mode
export const MAGIC_TRACK_INDICES = new Set([4, 17, 23, 30, 43, 49]);

// 5-cell colored home column for each color (pos 51..55)
export const HOME_COLUMNS = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

// Finished center positions inside the 3x3 royal home (pos === 56)
export const FINISH_SLOTS = {
  red: [[6.75, 6.25], [7.0, 6.42], [7.25, 6.25], [7.0, 6.08]],
  green: [[6.25, 6.75], [6.42, 7.0], [6.25, 7.25], [6.08, 7.0]],
  yellow: [[6.75, 7.75], [7.0, 7.58], [7.25, 7.75], [7.0, 7.92]],
  blue: [[7.75, 6.75], [7.58, 7.0], [7.75, 7.25], [7.92, 7.0]],
};

// 4 yard token resting positions inside each 6x6 corner yard (pos === -1)
export const YARD_SLOTS = {
  red: [[1.75, 1.75], [1.75, 3.75], [3.75, 1.75], [3.75, 3.75]],
  green: [[1.75, 10.75], [1.75, 12.75], [3.75, 10.75], [3.75, 12.75]],
  yellow: [[10.75, 10.75], [10.75, 12.75], [12.75, 10.75], [12.75, 12.75]],
  blue: [[10.75, 1.75], [10.75, 3.75], [12.75, 1.75], [12.75, 3.75]],
};

export const BASE_POS = -1;
export const LAST_MAIN_POS = 50; // pos 0..50 are on MAIN_TRACK (51 steps around outer loop)
export const HOME_COL_START = 51; // pos 51..55 are inside player's colored home column
export const HOME_FINISH_POS = 56; // exact roll required to reach 56
export const TOKENS_PER_PLAYER = 4;

// Seat assignments by player count (2P sits diagonally opposite)
export function getSeatColors(playerCount) {
  if (playerCount === 2) return ["red", "yellow"];
  if (playerCount === 3) return ["red", "green", "yellow"];
  return ["red", "green", "yellow", "blue"];
}

// Convert a player's relative token position (0..50) to global MAIN_TRACK index (0..51)
export function toGlobalTrackIndex(color, pos) {
  if (pos < 0 || pos > LAST_MAIN_POS) return null;
  return (START_INDEX[color] + pos) % 52;
}

export function isTrackIndexSafe(trackIndex) {
  return SAFE_TRACK_INDICES.has(trackIndex);
}

// Convert (color, pos, tokenIndex) into [row, col] floating grid coordinate (cell center is +0.5 in SVG)
export function getTokenGridCoords(color, pos, tokenIndex) {
  if (pos === BASE_POS) {
    return YARD_SLOTS[color][tokenIndex];
  }
  if (pos >= 0 && pos <= LAST_MAIN_POS) {
    const idx = toGlobalTrackIndex(color, pos);
    return MAIN_TRACK[idx];
  }
  if (pos >= HOME_COL_START && pos < HOME_FINISH_POS) {
    return HOME_COLUMNS[color][pos - HOME_COL_START];
  }
  return FINISH_SLOTS[color][tokenIndex];
}

// Compute every intermediate board cell for step-by-step animation
export function computeStepPath(color, fromPos, toPos, tokenIndex) {
  const path = [];
  if (fromPos === BASE_POS && toPos === 0) {
    path.push(getTokenGridCoords(color, 0, tokenIndex));
    return path;
  }
  for (let p = fromPos + 1; p <= toPos; p++) {
    path.push(getTokenGridCoords(color, p, tokenIndex));
  }
  return path;
}
