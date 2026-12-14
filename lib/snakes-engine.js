// Snakes & Ladders (Saanp Seedhi) 10x10 Royal Engine (JavaScript Only)

export const LADDERS = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  62: 81,
  74: 92,
  84: 96,
};

export const SNAKES = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  76: 58,
  89: 53,
  99: 41,
};

export const SNAKE_COLORS = [
  "#EF4444",
  "#A855F7",
  "#EC4899",
  "#F97316",
  "#06B6D4",
  "#E11D48",
  "#8B5CF6",
  "#DC2626",
];

// Convert cell number 1..100 into SVG center [x, y] in 0..10 coordinate space
export function cellToCoords(cell) {
  const n = Math.max(1, Math.min(100, Number(cell) || 1));
  const zeroBased = n - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const colInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const row = 9 - rowFromBottom;
  return [col + 0.5, row + 0.5];
}

export function rollSecureDice() {
  if (typeof globalThis !== "undefined" && globalThis.crypto && globalThis.crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function createSnakesState(playersInput) {
  const colors = ["#E63946", "#16A34A", "#F59E0B", "#2563EB"];
  const players = playersInput.map((p, idx) => ({
    id: p.id || `sp_${idx}`,
    username: p.username || `Player ${idx + 1}`,
    color: colors[idx % colors.length],
    isBot: Boolean(p.isBot),
    pos: 0,
    laddersClimbed: 0,
    snakesBitten: 0,
  }));

  return {
    players,
    turnIndex: 0,
    diceValue: 6,
    status: "active",
    winner: null,
    lastMessage: `${players[0].username}'s turn to roll!`,
    lastJump: null, // { type: "ladder" | "snake", from, to }
  };
}

export function stepSnakesTurn(prev, diceOverride = null) {
  if (!prev || prev.status !== "active") return prev;
  const next = JSON.parse(JSON.stringify(prev));
  const player = next.players[next.turnIndex];
  const dice = diceOverride || rollSecureDice();
  next.diceValue = dice;
  next.lastJump = null;

  const target = player.pos + dice;
  if (target > 100) {
    next.lastMessage = `${player.username} rolled ${dice} — needs exact ${100 - player.pos} to win!`;
    next.turnIndex = (next.turnIndex + 1) % next.players.length;
    return next;
  }

  player.pos = target;
  let msg = `${player.username} rolled ${dice} → Square ${target}`;

  if (LADDERS[target]) {
    const dest = LADDERS[target];
    player.pos = dest;
    player.laddersClimbed += 1;
    next.lastJump = { type: "ladder", from: target, to: dest };
    msg = `🪜 ${player.username} climbed Ladder ${target} → ${dest}!`;
  } else if (SNAKES[target]) {
    const dest = SNAKES[target];
    player.pos = dest;
    player.snakesBitten += 1;
    next.lastJump = { type: "snake", from: target, to: dest };
    msg = `🐍 Oh no! ${player.username} bitten by Snake ${target} → ${dest}!`;
  }

  if (player.pos === 100) {
    next.status = "finished";
    next.winner = player;
    next.lastMessage = `🏆 ${player.username} reached 100 & won Snakes & Ladders!`;
    return next;
  }

  if (dice === 6 && !next.lastJump?.type?.includes("snake")) {
    next.lastMessage = `${msg} • 🎲 Bonus roll for 6!`;
  } else {
    next.lastMessage = msg;
    next.turnIndex = (next.turnIndex + 1) % next.players.length;
  }

  return next;
}
