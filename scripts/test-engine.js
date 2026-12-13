const assert = require("assert");
const { MAIN_TRACK, HOME_FINISH_POS, SAFE_TRACK_INDICES, toGlobalTrackIndex } = require("../lib/game-rules.js");
const { createInitialGameState, rollDiceForState, applyTokenMove } = require("../lib/game-engine.js");
const { chooseAIMove } = require("../lib/ai-player.js");

console.log("Running Ludo Royal Engine Verification Suite...");

// 1. Verify board track geometry
assert.strictEqual(MAIN_TRACK.length, 52, "Main track must have exactly 52 cells");
const uniqueCells = new Set(MAIN_TRACK.map(([r, c]) => `${r},${c}`));
assert.strictEqual(uniqueCells.size, 52, "All 52 main track cells must be distinct");
assert.strictEqual(SAFE_TRACK_INDICES.size, 8, "Must have 8 classic safe cells");

// 2. Verify initial 2P diagonal colors
let state = createInitialGameState([
  { userId: "u1", username: "Alice" },
  { userId: "u2", username: "Bob" },
]);
assert.strictEqual(state.players[0].color, "red");
assert.strictEqual(state.players[1].color, "yellow");

// 3. Anti-cheat: wrong player cannot roll
let badRoll = rollDiceForState(state, "u2");
assert.strictEqual(badRoll.ok, false, "Wrong player must be rejected");

// 4. Rolling < 6 with all tokens in base auto-passes turn
let r1 = rollDiceForState(state, "u1", { _testDice: 4 });
assert.strictEqual(r1.ok, true);
assert.strictEqual(r1.autoPassed, true);
assert.strictEqual(r1.state.turnIndex, 1, "Turn should advance to player 2");

// 5. Rolling 6 unlocks base tokens and grants extra turn
let r2 = rollDiceForState(r1.state, "u2", { _testDice: 6 });
assert.strictEqual(r2.ok, true);
assert.deepStrictEqual(r2.state.validMoves, [0, 1, 2, 3]);
let m1 = applyTokenMove(r2.state, "u2", 0);
assert.strictEqual(m1.ok, true);
assert.strictEqual(m1.state.players[1].tokens[0], 0, "Token should exit base to pos 0");
assert.strictEqual(m1.state.turnIndex, 1, "Rolling 6 should grant bonus turn");

// 6. Three consecutive sixes forfeit
let r3 = rollDiceForState(m1.state, "u2", { _testDice: 6 });
let m2 = applyTokenMove(r3.state, "u2", 1);
assert.strictEqual(m2.state.consecutiveSixes, 2);
let r4 = rollDiceForState(m2.state, "u2", { _testDice: 6 });
assert.strictEqual(r4.autoPassed, true, "3rd consecutive 6 must forfeit turn");
assert.strictEqual(r4.state.turnIndex, 0, "Turn must pass after 3 sixes");
assert.strictEqual(r4.state.consecutiveSixes, 0);

// 7. Capture on vulnerable cell & protection on safe cell
let capState = createInitialGameState([
  { userId: "u1", username: "Red" },
  { userId: "u2", username: "Yellow" },
]);
// Red pos 2 -> global 2 (NOT safe). Yellow global 2 is pos (2 - 26 + 52) % 52 = 28.
capState.players[0].tokens[0] = 0; // Red at global 0
capState.players[1].tokens[0] = 28; // Yellow at global 2 (vulnerable!)
assert.strictEqual(toGlobalTrackIndex("yellow", 28), 2);
let capRoll = rollDiceForState(capState, "u1", { _testDice: 2 });
let capMove = applyTokenMove(capRoll.state, "u1", 0);
assert.strictEqual(capMove.captured.length, 1, "Red should capture Yellow on vulnerable cell");
assert.strictEqual(capMove.state.players[1].tokens[0], -1, "Captured token must return to base");
assert.strictEqual(capMove.state.turnIndex, 0, "Capture must grant bonus turn");

// Safe cell protection test (global 8 is a star safe cell!)
let safeState = createInitialGameState([
  { userId: "u1", username: "Red" },
  { userId: "u2", username: "Yellow" },
]);
safeState.players[0].tokens[0] = 5; // global 5
safeState.players[1].tokens[0] = 34; // (26 + 34) % 52 = 8 (STAR SAFE CELL!)
assert.strictEqual(toGlobalTrackIndex("yellow", 34), 8);
let safeRoll = rollDiceForState(safeState, "u1", { _testDice: 3 });
let safeMove = applyTokenMove(safeRoll.state, "u1", 0);
assert.strictEqual(safeMove.captured.length, 0, "Safe cell must protect opponent token");
assert.strictEqual(safeMove.state.players[1].tokens[0], 34, "Opponent remains on safe cell");

// 8. Exact roll required to enter home & Win detection
let winState = createInitialGameState([
  { userId: "u1", username: "Red" },
  { userId: "u2", username: "Yellow" },
]);
winState.players[0].tokens = [HOME_FINISH_POS, HOME_FINISH_POS, HOME_FINISH_POS, 54];
winState.players[0].finishedCount = 3;
// Roll 4 -> 54 + 4 = 58 > 56 -> invalid, auto-passes
let overshoot = rollDiceForState(winState, "u1", { _testDice: 4 });
assert.strictEqual(overshoot.autoPassed, true, "Overshooting home must not allow move");
// Roll 2 -> 54 + 2 = 56 -> EXACT WIN!
let exactRoll = rollDiceForState(winState, "u1", { _testDice: 2 });
assert.deepStrictEqual(exactRoll.state.validMoves, [3]);
let winMove = applyTokenMove(exactRoll.state, "u1", 3);
assert.strictEqual(winMove.gameFinished, true, "All 4 tokens home must end game");
assert.strictEqual(winMove.state.winnerId, "u1");
assert.strictEqual(winMove.state.rankings[0].rank, 1);

// 9. Smart Hard AI chooses capture over plain move
let aiState = createInitialGameState([
  { userId: "bot1", username: "AI", isBot: true, aiDifficulty: "hard" },
  { userId: "u2", username: "Human" },
]);
aiState.players[0].tokens = [0, 10, -1, -1];
aiState.players[1].tokens = [28, -1, -1, -1]; // global 2 (capturable by token 0 on roll 2!)
let aiRoll = rollDiceForState(aiState, "bot1", { _testDice: 2 });
const picked = chooseAIMove(aiRoll.state, "hard");
assert.strictEqual(picked, 0, "Hard AI should prioritize capturing opponent token");

// 10. Simulate full 4-player AI match to completion (verifies zero deadlocks!)
let sim = createInitialGameState([
  { userId: "b1", username: "Bot Red", isBot: true, aiDifficulty: "hard" },
  { userId: "b2", username: "Bot Green", isBot: true, aiDifficulty: "medium" },
  { userId: "b3", username: "Bot Yellow", isBot: true, aiDifficulty: "easy" },
  { userId: "b4", username: "Bot Blue", isBot: true, aiDifficulty: "hard" },
]);
let steps = 0;
while (sim.status === "active" && steps < 4000) {
  const actor = sim.players[sim.turnIndex];
  const roll = rollDiceForState(sim, actor.userId);
  assert.strictEqual(roll.ok, true);
  sim = roll.state;
  if (sim.phase === "MOVE") {
    const choice = chooseAIMove(sim, actor.aiDifficulty);
    const move = applyTokenMove(sim, actor.userId, choice);
    assert.strictEqual(move.ok, true);
    sim = move.state;
  }
  steps++;
}
assert.strictEqual(sim.status, "finished", `4P AI game should finish cleanly (steps=${steps})`);
console.log(`ALL ENGINE TESTS PASSED! Full 4P AI match finished in ${steps} turns. Winner: ${sim.rankings[0].username}`);
