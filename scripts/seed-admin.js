// Bootstrap Admin Users, RBAC Roles, Default Rewards & Premium Store Catalog (run: pnpm seed)
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { getDb, getClientPromise } = require("../lib/mongodb.js");
const { ensureDefaultPlatformData } = require("../lib/seed-defaults.js");

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

loadEnv();

async function main() {
  await ensureDefaultPlatformData();

  const username = process.env.ADMIN_USERNAME || "royaladmin";
  const email = (process.env.ADMIN_EMAIL || "admin@ludoroyal.app").toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "ChangeMeRoyal#2026";
  const passwordHash = await bcrypt.hash(password, 10);

  const db = await getDb();
  const now = new Date();

  // Upsert SUPER_ADMIN in isolated admin_users collection
  await db.collection("admin_users").updateOne(
    { emailLower: email },
    {
      $set: {
        username,
        usernameLower: username.toLowerCase(),
        email,
        emailLower: email,
        passwordHash,
        roleKey: "SUPER_ADMIN",
        active: true,
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now, lastLoginAt: null },
    },
    { upsert: true }
  );

  // Also ensure a player account exists for testing
  await db.collection("users").updateOne(
    { emailLower: email },
    {
      $set: {
        role: "admin",
        isBanned: false,
        updatedAt: now,
      },
      $setOnInsert: {
        playerId: "LR-ADMIN1",
        referralCode: "LR-ADMIN1",
        username,
        usernameLower: username.toLowerCase(),
        email,
        emailLower: email,
        passwordHash,
        avatar: "crown",
        isGuest: false,
        isOnline: false,
        lastSeen: now,
        equipped: { tokenSkin: null, diceSkin: null, boardTheme: null, profileFrame: null, animation: null },
        stats: { wins: 0, matches: 0, captures: 0, winRate: 0, points: 0 },
        settings: { soundEnabled: true, musicEnabled: false, volume: 0.75, autoMoveSingle: true, vibrationEnabled: true },
        createdAt: now,
      },
    },
    { upsert: true }
  );

  console.log(`Seeded SUPER_ADMIN (${username} / ${email}), RBAC roles, rewards, and store catalog.`);
  const client = await getClientPromise();
  await client.close();
}

main().catch((err) => {
  console.error("[seed-admin] Failed:", err.message);
  process.exit(1);
});
