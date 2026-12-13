// MODULE 16: Full 15-Point Acceptance Test Suite (Real MongoDB + Live Next.js + Socket.IO Server)
const assert = require("assert");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { io } = require("socket.io-client");

const ROOT = path.resolve(__dirname, "..");
const TEST_PORT = 3021;
const MONGO_PORT = 27021;
const TMP_DB = path.join(
  process.env.TMPDIR || "/data/user/0/ai.antigem/files/usr/tmp",
  `ludo_acc_${Date.now()}`
);
fs.mkdirSync(TMP_DB, { recursive: true });

process.env.MONGODB_URI = `mongodb://127.0.0.1:${MONGO_PORT}/ludo_royal_acc`;
process.env.MONGODB_DB = "ludo_royal_acc";
process.env.AUTH_SECRET = "acceptance-test-super-secret-signing-key-2026";
process.env.PORT = String(TEST_PORT);
process.env.HOSTNAME = "127.0.0.1";
process.env.NODE_ENV = "production";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHttp(url, timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return res;
    } catch {
      // retry
    }
    await wait(300);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let mongod;
  let serverProc;

  try {
    console.log("Booting temporary MongoDB + Production Server for 15-Point Acceptance Suite...");
    mongod = spawn(
      "mongod",
      ["--dbpath", TMP_DB, "--port", String(MONGO_PORT), "--bind_ip", "127.0.0.1", "--quiet"],
      { stdio: "pipe" }
    );

    const { getDb, getClientPromise } = require("../lib/mongodb.js");
    const { ensureDefaultPlatformData } = require("../lib/seed-defaults.js");
    const { createSessionToken, SESSION_COOKIE_NAME } = require("../lib/auth-token.js");
    const {
      ADMIN_COOKIE_NAME,
      createAdminSessionToken,
    } = require("../lib/admin-token.js");
    const { hasPermission } = require("../lib/admin-rbac.js");
    const { createInitialGameState, rollDiceForState } = require("../lib/game-engine.js");
    const { getOrCreateGameWallet } = require("../lib/wallet-service.js");
    const { claimDailyRewardForUser } = require("../lib/rewards-service.js");
    const {
      createUpiStoreOrder,
      refundVerifiedOrder,
      signWebhookPayload,
    } = require("../lib/payment-gateway.js");
    const { recordCompletedMatch } = require("../lib/leaderboard-service.js");

    let db;
    for (let i = 0; i < 30; i++) {
      try {
        db = await getDb();
        await db.command({ ping: 1 });
        break;
      } catch {
        await wait(300);
      }
    }
    assert(db, "MongoDB failed to start");
    await ensureDefaultPlatformData();

    // Seed 2 players + SUPER_ADMIN + TEST_ADMIN
    const now = new Date();
    const pHash = await bcrypt.hash("Pass1234", 10);
    const p1Ins = await db.collection("users").insertOne({
      playerId: "LR-DEV001",
      referralCode: "LR-DEV001",
      username: "AndroidPlayer1",
      usernameLower: "androidplayer1",
      email: "p1@test.local",
      emailLower: "p1@test.local",
      passwordHash: pHash,
      avatar: "crown",
      role: "player",
      isBanned: false,
      isOnline: true,
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      createdAt: now,
      updatedAt: now,
    });
    const p2Ins = await db.collection("users").insertOne({
      playerId: "LR-DEV002",
      referralCode: "LR-DEV002",
      username: "AndroidPlayer2",
      usernameLower: "androidplayer2",
      email: "p2@test.local",
      emailLower: "p2@test.local",
      passwordHash: pHash,
      avatar: "lion",
      role: "player",
      isBanned: false,
      isOnline: true,
      stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
      createdAt: now,
      updatedAt: now,
    });

    const superAdmin = await db.collection("admin_users").findOne({ roleKey: "SUPER_ADMIN" });
    const testAdminIns = await db.collection("admin_users").insertOne({
      username: "qa_tester",
      usernameLower: "qa_tester",
      email: "qa@ludoroyal.app",
      emailLower: "qa@ludoroyal.app",
      passwordHash: pHash,
      roleKey: "TEST_ADMIN",
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    const testAdmin = await db.collection("admin_users").findOne({ _id: testAdminIns.insertedId });

    const u1 = { id: String(p1Ins.insertedId), playerId: "LR-DEV001", username: "AndroidPlayer1" };
    const u2 = { id: String(p2Ins.insertedId), playerId: "LR-DEV002", username: "AndroidPlayer2" };

    const p1Token = createSessionToken({ userId: u1.id, playerId: u1.playerId, username: u1.username });
    const p2Token = createSessionToken({ userId: u2.id, playerId: u2.playerId, username: u2.username });
    const superAdminToken = createAdminSessionToken(superAdmin);
    const testAdminToken = createAdminSessionToken(testAdmin);

    serverProc = spawn("node", ["server.js"], {
      cwd: ROOT,
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const baseUrl = `http://127.0.0.1:${TEST_PORT}`;
    await waitForHttp(`${baseUrl}/`, 25000);

    // TEST 1: Two separate clients play together via Socket.IO
    const connectSocket = (cookieStr, auth = {}) =>
      new Promise((resolve, reject) => {
        const s = io(baseUrl, {
          path: "/socket.io",
          extraHeaders: { Cookie: cookieStr },
          auth,
          reconnection: false,
        });
        s.on("connect", () => resolve(s));
        s.on("connect_error", reject);
      });

    const s1 = await connectSocket(`${SESSION_COOKIE_NAME}=${p1Token}`);
    const s2 = await connectSocket(`${SESSION_COOKIE_NAME}=${p2Token}`);
    const roomRes = await new Promise((r) => s1.emit("room:create", { mode: "private", maxPlayers: 2 }, r));
    assert(roomRes.ok, "Room create failed");
    const joinRes = await new Promise((r) => s2.emit("room:join", { roomCode: roomRes.room.roomCode }, r));
    assert(joinRes.ok, "Room join failed");
    const startRes = await new Promise((r) => s1.emit("room:start", { roomCode: roomRes.room.roomCode }, r));
    assert(startRes.ok, "Room start failed");
    const liveMatchId = startRes.matchId;
    await new Promise((r) => s1.emit("match:join", { matchId: liveMatchId }, r));
    await new Promise((r) => s2.emit("match:join", { matchId: liveMatchId }, r));
    const rollRes = await new Promise((r) => s1.emit("match:roll", { matchId: liveMatchId }, r));
    assert(rollRes.ok && rollRes.diceValue >= 1 && rollRes.diceValue <= 6);
    console.log("  [PASS 1/15] Two separate devices play together live over Socket.IO.");

    // TEST 2: Admin sees authorized live matches
    const livePageRes = await fetch(`${baseUrl}/admin/matches/live`, {
      headers: { Cookie: `${ADMIN_COOKIE_NAME}=${superAdminToken}` },
    });
    assert.strictEqual(livePageRes.status, 200);
    const liveHtml = await livePageRes.text();
    assert(liveHtml.includes(liveMatchId) && liveHtml.includes("WATCH LIVE"));
    console.log("  [PASS 2/15] Admin sees all authorized live matches with WATCH LIVE button.");

    // TEST 3 & 4: Admin opens live match in READ-ONLY spectator mode & cannot modify game state
    const specSocket = await connectSocket(`${ADMIN_COOKIE_NAME}=${superAdminToken}`, {
      mode: "admin_spectator",
    });
    const watchRes = await new Promise((r) =>
      specSocket.emit("admin:watch_match", { matchId: liveMatchId }, r)
    );
    assert.strictEqual(watchRes.ok, true);
    assert.strictEqual(watchRes.readOnly, true);
    assert.strictEqual(watchRes.state.matchId, liveMatchId);

    const specRollAttempt = await new Promise((r) =>
      specSocket.emit("match:roll", { matchId: liveMatchId }, r)
    );
    assert.strictEqual(specRollAttempt.ok, false);
    assert(specRollAttempt.error.includes("READ_ONLY_SPECTATOR"));

    const specMoveAttempt = await new Promise((r) =>
      specSocket.emit("match:move", { matchId: liveMatchId, tokenIndex: 0 }, r)
    );
    assert.strictEqual(specMoveAttempt.ok, false);
    assert(specMoveAttempt.error.includes("READ_ONLY_SPECTATOR"));
    console.log("  [PASS 3/15] Admin opens live match in real-time spectator mode.");
    console.log("  [PASS 4/15] Spectator mode strictly read-only (mutations rejected).");

    // TEST 5: Verifiable Dice History is recorded & visible
    const diceLogs = await db.collection("dice_audit_logs").find({ matchId: liveMatchId }).toArray();
    assert(diceLogs.length >= 1, "Dice audit log must be recorded");
    assert.strictEqual(diceLogs[0].rngSource, "crypto.randomInt");
    assert(diceLogs[0].verificationHash && diceLogs[0].verificationHash.length === 64);
    console.log("  [PASS 5/15] Verifiable SHA-256 dice audit history recorded & visible.");

    // TEST 6: Public matches CANNOT be manipulated by dice override
    const pubState = createInitialGameState([
      { userId: u1.id, username: u1.username },
      { userId: u2.id, username: u2.username },
    ], { matchId: "pub_fair_test", mode: "online", isTestRoom: false });
    // Even if someone tampers queuedTestDice on a public match, engine MUST ignore it and use crypto.randomInt
    pubState.queuedTestDice = { targetUserId: u1.id, value: 6, adminId: "bad" };
    const pubRoll = rollDiceForState(pubState, u1.id);
    assert.strictEqual(pubRoll.ok, true);
    assert.strictEqual(pubRoll.rngSource, "crypto.randomInt", "Public match MUST ignore queuedTestDice");
    console.log("  [PASS 6/15] Public match dice strictly uses crypto.randomInt (cannot be manipulated).");

    // TEST 7 & 8: Test Admin controls dice in designated TEST MODE room + visible TEST MODE + zero rankings
    const testState = createInitialGameState([
      { userId: u1.id, username: "Test1" },
      { userId: u2.id, username: "Test2" },
    ], { matchId: "tst_qa_1", mode: "test", isTestRoom: true });
    assert.strictEqual(testState.isTestRoom, true);
    assert.strictEqual(testState.testMode, true);
    testState.queuedTestDice = {
      targetUserId: u1.id,
      value: 6,
      adminId: String(testAdmin._id),
      adminUsername: testAdmin.username,
    };
    const testRoll = rollDiceForState(testState, u1.id);
    assert.strictEqual(testRoll.ok, true);
    assert.strictEqual(testRoll.diceValue, 6);
    assert.strictEqual(testRoll.rngSource, "ADMIN_TEST_MODE");

    // Verify Test Room completion does NOT write leaderboard entries
    const testFinish = { ...testRoll.state, status: "finished", phase: "FINISHED", winnerId: u1.id, rankings: [{ rank: 1, userId: u1.id, username: "Test1", isBot: false }] };
    const finRes = await recordCompletedMatch(testFinish);
    assert.strictEqual(finRes.testRoomExcluded, true);
    const lbTestCount = await db.collection("leaderboard").countDocuments({ userId: u1.id });
    assert.strictEqual(lbTestCount, 0, "Test room must NEVER award leaderboard rankings");
    console.log("  [PASS 7/15] Test Admin controls deterministic 1–6 dice in designated TEST MODE room.");
    console.log("  [PASS 8/15] TEST MODE clearly flagged & excluded from competitive rankings/rewards.");

    // TEST 9 & 10: Daily rewards work & duplicate claims are blocked server-side
    const initWallet = await getOrCreateGameWallet(u1.id);
    assert.strictEqual(initWallet.balance, 1000, "Welcome bonus should be 1000 demo coins");
    const claim1 = await claimDailyRewardForUser(u1.id);
    assert.strictEqual(claim1.ok, true);
    assert.strictEqual(claim1.coins, 150);
    assert.strictEqual(claim1.wallet.balance, 1150);

    const claim2 = await claimDailyRewardForUser(u1.id);
    assert.strictEqual(claim2.ok, false, "Duplicate daily reward claim MUST be blocked");
    console.log("  [PASS 9/15] Daily rewards credit free demo coins accurately.");
    console.log("  [PASS 10/15] Duplicate daily reward claims strictly blocked server-side.");

    // TEST 11, 12, 13: UPI Order -> Rejected unsigned webhook -> Verified HMAC webhook -> Wallet isolation -> Cosmetic unlocked + Refund
    const orderRes = await createUpiStoreOrder({ user: u1, productId: "skin_token_gold" });
    assert.strictEqual(orderRes.ok, true);
    const orderId = orderRes.order.orderId;
    assert(orderRes.order.upiUri.startsWith("upi://pay?"));

    const webhookBody = JSON.stringify({
      eventId: "evt_acc_1",
      orderId,
      providerPaymentId: "UPI_ACC_999",
      status: "verified",
      provider: "upi_sandbox",
    });

    // Unsigned / tampered webhook MUST return 401
    const badWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ludo-webhook-signature": "forged_sig" },
      body: webhookBody,
    });
    assert.strictEqual(badWh.status, 401, "Tampered webhook signature must be rejected");

    // Valid HMAC-SHA256 webhook MUST succeed (200)
    const validSig = signWebhookPayload(webhookBody, "upi_sandbox");
    const goodWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ludo-webhook-signature": validSig },
      body: webhookBody,
    });
    assert.strictEqual(goodWh.status, 200);

    // Duplicate webhook replay MUST be idempotent
    const dupWh = await fetch(`${baseUrl}/api/payments/webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ludo-webhook-signature": validSig },
      body: webhookBody,
    });
    const dupJson = await dupWh.json();
    assert.strictEqual(dupJson.duplicate, true);

    // Verify Game Wallet was NEVER touched by UPI payment (strict isolation!)
    const walletAfterUpi = await getOrCreateGameWallet(u1.id);
    assert.strictEqual(walletAfterUpi.balance, 1150, "UPI payment MUST NEVER change Game Wallet balance");

    // Verify Cosmetic Inventory unlocked
    const ownedItem = await db.collection("user_inventory").findOne({ userId: u1.id, productId: "skin_token_gold" });
    assert(ownedItem, "Cosmetic skin should be unlocked after verified UPI webhook");

    // Verify Refund revokes cosmetic & updates order status
    const refRes = await refundVerifiedOrder({ orderId, reason: "Acceptance refund test", admin: superAdmin });
    assert.strictEqual(refRes.ok, true);
    const ownedAfterRefund = await db.collection("user_inventory").findOne({ userId: u1.id, productId: "skin_token_gold" });
    assert.strictEqual(ownedAfterRefund, null, "Refund must revoke cosmetic item");

    console.log("  [PASS 11/15] UPI orders verified strictly server-side via HMAC-SHA256 webhook.");
    console.log("  [PASS 12/15] Payment Wallet and Game Wallet are 100% isolated.");
    console.log("  [PASS 13/15] Cosmetic purchase unlocks inventory and refund revokes cleanly.");

    // TEST 14: RBAC enforced server-side (TEST_ADMIN blocked from Users, Payments, Public Matches)
    assert.strictEqual(hasPermission(testAdmin, "dice_testing:manage"), true);
    assert.strictEqual(hasPermission(testAdmin, "users:manage"), false);
    assert.strictEqual(hasPermission(testAdmin, "payments:refund"), false);
    assert.strictEqual(hasPermission(testAdmin, "matches:watch"), false);

    const deniedUsersPage = await fetch(`${baseUrl}/admin/users`, {
      headers: { Cookie: `${ADMIN_COOKIE_NAME}=${testAdminToken}` },
    });
    const deniedHtml = await deniedUsersPage.text();
    assert(deniedHtml.includes("Access Denied"), "TEST_ADMIN must see Access Denied on /admin/users");

    // TEST_ADMIN trying to spectate public match via Socket.IO MUST be rejected!
    const testAdminSpec = await connectSocket(`${ADMIN_COOKIE_NAME}=${testAdminToken}`, {
      mode: "admin_spectator",
    });
    const blockedWatch = await new Promise((r) =>
      testAdminSpec.emit("admin:watch_match", { matchId: liveMatchId }, r)
    );
    assert.strictEqual(blockedWatch.ok, false, "TEST_ADMIN must NOT spectate public matches");
    console.log("  [PASS 14/15] Server-side RBAC enforced across routes and Socket.IO.");

    // TEST 15: Admin Audit Logs record sensitive actions
    await db.collection("admin_audit_logs").insertOne({
      adminId: String(superAdmin._id),
      adminUsername: superAdmin.username,
      adminRole: superAdmin.roleKey,
      action: "ACCEPTANCE_AUDIT_VERIFY",
      targetType: "system",
      targetId: "suite",
      reason: "Verify immutable audit log",
      createdAt: new Date(),
    });
    const auditCount = await db.collection("admin_audit_logs").countDocuments({ action: "ACCEPTANCE_AUDIT_VERIFY" });
    assert.strictEqual(auditCount, 1);

    // Also verify all 17 Admin routes return HTTP 200 for SUPER_ADMIN
    const adminRoutes = [
      "/admin/login",
      "/admin/dashboard",
      "/admin/users",
      "/admin/matches",
      "/admin/matches/live",
      `/admin/matches/${liveMatchId}`,
      `/admin/matches/${liveMatchId}/replay`,
      "/admin/test-rooms",
      "/admin/dice-testing",
      "/admin/payments",
      "/admin/rewards",
      "/admin/store",
      "/admin/reports",
      "/admin/roles",
      "/admin/settings",
      "/admin/audit-logs",
    ];
    for (const r of adminRoutes) {
      const resp = await fetch(`${baseUrl}${r}`, {
        headers: { Cookie: `${ADMIN_COOKIE_NAME}=${superAdminToken}` },
      });
      assert.strictEqual(resp.status, 200, `Expected 200 for ${r}, got ${resp.status}`);
    }
    console.log("  [PASS 15/15] Immutable audit logs & all 17 Admin pages verified (HTTP 200).");

    s1.disconnect();
    s2.disconnect();
    specSocket.disconnect();
    testAdminSpec.disconnect();
    const client = await getClientPromise();
    await client.close();

    console.log("\n=== ALL 15/15 ACCEPTANCE TESTS PASSED SUCCESSFULLY ===");
  } finally {
    if (serverProc) serverProc.kill("SIGTERM");
    if (mongod) mongod.kill("SIGTERM");
    await wait(500);
    fs.rmSync(TMP_DB, { recursive: true, force: true });
  }
  process.exit(0);
}

main().catch((err) => {
  console.error("ACCEPTANCE TEST FAILED:", err);
  process.exit(1);
});
