// End-to-End Verification: Real MongoDB + Custom Next.js/Socket.IO Server + 2-Client Multiplayer
const assert = require("assert");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { io } = require("socket.io-client");
const { ObjectId } = require("mongodb");

const ROOT = path.resolve(__dirname, "..");
const TEST_PORT = 3019;
const MONGO_PORT = 27019;
const TMP_DB = path.join(process.env.TMPDIR || "/data/user/0/ai.antigem/files/usr/tmp", `ludo_e2e_${Date.now()}`);

fs.mkdirSync(TMP_DB, { recursive: true });

process.env.MONGODB_URI = `mongodb://127.0.0.1:${MONGO_PORT}/ludo_royal_e2e`;
process.env.MONGODB_DB = "ludo_royal_e2e";
process.env.AUTH_SECRET = "e2e-test-super-secret-signing-key-2026-ludo-royal";
process.env.PORT = String(TEST_PORT);
process.env.HOSTNAME = "127.0.0.1";
process.env.NODE_ENV = "production";

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return res;
    } catch {
      // retry
    }
    await wait(350);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let mongod;
  let serverProc;

  try {
    console.log("1. Starting temporary local mongod for E2E verification...");
    mongod = spawn("mongod", [
      "--dbpath", TMP_DB,
      "--port", String(MONGO_PORT),
      "--bind_ip", "127.0.0.1",
      "--quiet",
    ], { stdio: "pipe" });

    // Wait for MongoDB connection
    const { getDb, getClientPromise } = require("../lib/mongodb.js");
    const { createSessionToken, SESSION_COOKIE_NAME } = require("../lib/auth-token.js");
    const { recordCompletedMatch } = require("../lib/leaderboard-service.js");
    const { createInitialGameState } = require("../lib/game-engine.js");

    let db;
    for (let i = 0; i < 30; i++) {
      try {
        db = await getDb();
        await db.command({ ping: 1 });
        break;
      } catch {
        await wait(350);
      }
    }
    assert(db, "MongoDB did not start in time");
    console.log("   MongoDB connected & all collection indexes initialized.");

    // Seed 2 real users directly into test DB
    const now = new Date();
    const u1Res = await db.collection("users").insertOne({
      playerId: "LR-TEST01",
      username: "QueenAria",
      usernameLower: "queenaria",
      email: "aria@test.local",
      emailLower: "aria@test.local",
      avatar: "crown",
      role: "admin",
      isGuest: false,
      isBanned: false,
      isOnline: false,
      lastSeen: now,
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      settings: { soundEnabled: true, musicEnabled: false, volume: 0.75, autoMoveSingle: true, vibrationEnabled: true },
      createdAt: now,
      updatedAt: now,
    });
    const u2Res = await db.collection("users").insertOne({
      playerId: "LR-TEST02",
      username: "KingRohan",
      usernameLower: "kingrohan",
      email: "rohan@test.local",
      emailLower: "rohan@test.local",
      avatar: "lion",
      role: "player",
      isGuest: false,
      isBanned: false,
      isOnline: false,
      lastSeen: now,
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      settings: { soundEnabled: true, musicEnabled: false, volume: 0.75, autoMoveSingle: true, vibrationEnabled: true },
      createdAt: now,
      updatedAt: now,
    });

    const u1Id = String(u1Res.insertedId);
    const u2Id = String(u2Res.insertedId);

    const token1 = createSessionToken({ userId: u1Id, playerId: "LR-TEST01", username: "QueenAria", role: "admin" });
    const token2 = createSessionToken({ userId: u2Id, playerId: "LR-TEST02", username: "KingRohan", role: "player" });

    console.log("2. Starting production Next.js + Socket.IO server.js...");
    serverProc = spawn("node", ["server.js"], {
      cwd: ROOT,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let serverLogs = "";
    serverProc.stdout.on("data", (d) => (serverLogs += d.toString()));
    serverProc.stderr.on("data", (d) => (serverLogs += d.toString()));

    const baseUrl = `http://127.0.0.1:${TEST_PORT}`;
    await waitForHttp(`${baseUrl}/`, 25000);
    console.log("   Server is live!");

    // 3. Verify HTTP SSR routes & PWA static files
    const routes = [
      "/",
      "/login",
      "/register",
      "/leaderboard",
      "/settings",
      "/manifest.json",
      "/sw.js",
      "/icons/icon-192.png",
      "/sounds/dice.wav",
    ];
    for (const r of routes) {
      const res = await fetch(`${baseUrl}${r}`);
      assert.strictEqual(res.status, 200, `Expected 200 for ${r}, got ${res.status}`);
    }
    // Verify protected Admin page with Admin cookie vs Player cookie
    const adminOk = await fetch(`${baseUrl}/admin`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${token1}` },
    });
    const adminHtml = await adminOk.text();
    assert(adminHtml.includes("Royal Admin Command Center"), "Admin should see dashboard");

    const adminDenied = await fetch(`${baseUrl}/admin`, {
      headers: { Cookie: `${SESSION_COOKIE_NAME}=${token2}` },
    });
    const deniedHtml = await adminDenied.text();
    assert(deniedHtml.includes("Admin Access Required"), "Non-admin must be blocked from Admin Dashboard");
    console.log("   All HTTP routes, PWA assets & Admin RBAC verified (200 OK).");

    // 4. Verify unauthenticated Socket.IO connection is rejected
    await new Promise((resolve, reject) => {
      const unauth = io(baseUrl, { path: "/socket.io", reconnection: false });
      unauth.on("connect", () => {
        unauth.disconnect();
        reject(new Error("Unauthenticated socket should have been rejected"));
      });
      unauth.on("connect_error", (err) => {
        assert.strictEqual(err.message, "AUTH_REQUIRED");
        unauth.disconnect();
        resolve();
      });
    });
    console.log("   Socket.IO auth guard verified (rejected unauthenticated client).");

    // 5. Connect 2 authenticated Socket.IO players
    const connectClient = (token) =>
      new Promise((resolve, reject) => {
        const s = io(baseUrl, {
          path: "/socket.io",
          extraHeaders: { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
          reconnection: false,
        });
        s.on("connect", () => resolve(s));
        s.on("connect_error", reject);
      });

    const s1 = await connectClient(token1);
    const s2 = await connectClient(token2);

    // 6. Test Private Room creation -> Join -> Start -> Live Authoritative Dice Roll + Anti-Cheat
    const created = await new Promise((resolve) =>
      s1.emit("room:create", { mode: "private", maxPlayers: 2, name: "Royal Test Table" }, resolve)
    );
    assert.strictEqual(created.ok, true);
    const roomCode = created.room.roomCode;
    assert.strictEqual(roomCode.length, 6);

    const joined = await new Promise((resolve) => s2.emit("room:join", { roomCode }, resolve));
    assert.strictEqual(joined.ok, true);
    assert.strictEqual(joined.room.players.length, 2);

    const started = await new Promise((resolve) => s1.emit("room:start", { roomCode }, resolve));
    assert.strictEqual(started.ok, true);
    const matchId = started.matchId;

    const j1 = await new Promise((resolve) => s1.emit("match:join", { matchId }, resolve));
    const j2 = await new Promise((resolve) => s2.emit("match:join", { matchId }, resolve));
    assert.strictEqual(j1.ok, true);
    assert.strictEqual(j2.ok, true);

    // Anti-cheat: Player 2 tries to roll on Player 1's turn -> MUST FAIL
    const cheatRoll = await new Promise((resolve) => s2.emit("match:roll", { matchId }, resolve));
    assert.strictEqual(cheatRoll.ok, false, "Out-of-turn roll must be rejected");

    // Player 1 rolls -> Player 2 receives live match:state broadcast!
    const stateBroadcastPromise = new Promise((resolve) => {
      s2.once("match:state", (payload) => resolve(payload));
    });
    const validRoll = await new Promise((resolve) => s1.emit("match:roll", { matchId }, resolve));
    assert.strictEqual(validRoll.ok, true);
    assert(validRoll.diceValue >= 1 && validRoll.diceValue <= 6);
    const synced = await stateBroadcastPromise;
    assert.strictEqual(synced.state.diceValue, validRoll.diceValue);
    console.log(`   Live 2-player Private Room & Socket.IO turn sync verified (rolled ${validRoll.diceValue}).`);

    // 7. Test Quick Match live matchmaking
    const matchedP1 = new Promise((resolve) => s1.once("matchmaking:matched", resolve));
    const matchedP2 = new Promise((resolve) => s2.once("matchmaking:matched", resolve));
    await new Promise((resolve) => s1.emit("matchmaking:join", { queueKey: "quick" }, resolve));
    await new Promise((resolve) => s2.emit("matchmaking:join", { queueKey: "quick" }, resolve));
    const [mA, mB] = await Promise.all([matchedP1, matchedP2]);
    assert.strictEqual(mA.matchId, mB.matchId);
    console.log(`   Real-time Quick Match matchmaking verified (matchId=${mA.matchId}).`);

    // 8. Verify completed match persistence -> game_history + users.stats + leaderboard (global/weekly/monthly)
    const finState = createInitialGameState([
      { userId: u1Id, playerId: "LR-TEST01", username: "QueenAria", avatar: "crown" },
      { userId: u2Id, playerId: "LR-TEST02", username: "KingRohan", avatar: "lion" },
    ], { matchId: "e2e_fin_match", mode: "online" });
    finState.status = "finished";
    finState.phase = "FINISHED";
    finState.winnerId = u1Id;
    finState.rankings = [
      { rank: 1, userId: u1Id, playerId: "LR-TEST01", username: "QueenAria", avatar: "crown", color: "red", isBot: false, captures: 3, tokensHome: 4 },
      { rank: 2, userId: u2Id, playerId: "LR-TEST02", username: "KingRohan", avatar: "lion", color: "yellow", isBot: false, captures: 1, tokensHome: 2 },
    ];
    await recordCompletedMatch(finState);

    const histCount = await db.collection("game_history").countDocuments({ matchId: "e2e_fin_match" });
    const lbCount = await db.collection("leaderboard").countDocuments({ userId: u1Id });
    const updatedWinner = await db.collection("users").findOne({ _id: new ObjectId(u1Id) });
    assert.strictEqual(histCount, 2, "History should record both human players");
    assert.strictEqual(lbCount, 3, "Leaderboard should upsert global, weekly, and monthly entries");
    assert.strictEqual(updatedWinner.stats.wins, 1);
    assert.strictEqual(updatedWinner.stats.points, 100);
    console.log("   Leaderboard (Global/Weekly/Monthly) & Game History persistence verified!");

    s1.disconnect();
    s2.disconnect();
    const client = await getClientPromise();
    await client.close();
    console.log("\n=== ALL E2E TESTS PASSED SUCCESSFULLY ===");
  } finally {
    if (serverProc) serverProc.kill("SIGTERM");
    if (mongod) mongod.kill("SIGTERM");
    await wait(500);
    fs.rmSync(TMP_DB, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
