// MongoDB Native Driver (MongoClient) Singleton Connection & Full Schema Indexes
import { MongoClient } from "mongodb";

const options = {
  maxPoolSize: 25,
  serverSelectionTimeoutMS: 8000,
  socketTimeoutMS: 45000,
};

function getMongoUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri || !uri.trim()) {
    throw new Error(
      "Missing MONGODB_URI environment variable. Set your MongoDB URI in .env.local."
    );
  }
  return uri.trim();
}

export function getDbName() {
  return (process.env.MONGODB_DB || "ludo_royal").trim();
}

export function getClientPromise() {
  const uri = getMongoUri();

  if (!global._ludoRoyalMongoPromise || global._ludoRoyalMongoUri !== uri) {
    const client = new MongoClient(uri, options);
    global._ludoRoyalMongoUri = uri;
    global._ludoRoyalMongoPromise = client.connect().catch((err) => {
      global._ludoRoyalMongoPromise = null;
      throw err;
    });
  }
  return global._ludoRoyalMongoPromise;
}

export async function ensureIndexes(db) {
  if (global._ludoRoyalIndexesReadyV2) return;
  if (global._ludoRoyalIndexesPromise) {
    return global._ludoRoyalIndexesPromise;
  }

  const specs = [
    ["users", { usernameLower: 1 }, { unique: true }],
    ["users", { playerId: 1 }, { unique: true }],
    ["users", { emailLower: 1 }, { unique: true, sparse: true }],
    ["users", { referralCode: 1 }, { unique: true, sparse: true }],
    ["users", { isOnline: 1, lastSeen: -1 }, {}],
    ["users", { role: 1 }, {}],
    ["rooms", { roomCode: 1 }, { unique: true }],
    ["rooms", { status: 1, mode: 1, createdAt: -1 }, {}],
    ["rooms", { isTestRoom: 1, status: 1 }, {}],
    ["rooms", { hostId: 1 }, {}],
    ["matches", { matchId: 1 }, { unique: true }],
    ["matches", { status: 1, updatedAt: -1 }, {}],
    ["matches", { isTestRoom: 1, status: 1 }, {}],
    ["matches", { "players.userId": 1, startedAt: -1 }, {}],
    ["game_history", { userId: 1, completedAt: -1 }, {}],
    ["game_history", { matchId: 1 }, {}],
    ["game_events", { matchId: 1, seq: 1 }, {}],
    ["game_events", { createdAt: -1 }, {}],
    ["dice_audit_logs", { matchId: 1, seq: 1 }, {}],
    ["dice_audit_logs", { isTestRoom: 1, createdAt: -1 }, {}],
    ["leaderboard", { period: 1, periodKey: 1, userId: 1 }, { unique: true }],
    ["leaderboard", { period: 1, periodKey: 1, points: -1, wins: -1, winRate: -1 }, {}],
    ["friendships", { pairKey: 1 }, { unique: true }],
    ["friendships", { requesterId: 1, status: 1 }, {}],
    ["friendships", { recipientId: 1, status: 1 }, {}],
    ["notifications", { userId: 1, read: 1, createdAt: -1 }, {}],
    ["wallets", { userId: 1 }, { unique: true }],
    ["wallet_transactions", { userId: 1, createdAt: -1 }, {}],
    ["wallet_transactions", { type: 1, createdAt: -1 }, {}],
    ["payment_orders", { orderId: 1 }, { unique: true }],
    [
      "payment_orders",
      { utrNumber: 1 },
      { unique: true, partialFilterExpression: { utrNumber: { $type: "string" } } },
    ],
    ["payment_orders", { userId: 1, createdAt: -1 }, {}],
    ["payment_orders", { status: 1, createdAt: -1 }, {}],
    ["payment_webhooks", { eventId: 1 }, { unique: true }],
    ["payment_webhooks", { orderId: 1 }, {}],
    ["store_products", { productId: 1 }, { unique: true }],
    ["store_products", { category: 1, active: 1 }, {}],
    ["user_inventory", { userId: 1, productId: 1 }, { unique: true }],
    ["user_inventory", { userId: 1, category: 1 }, {}],
    ["subscriptions", { userId: 1, status: 1 }, {}],
    ["subscriptions", { orderId: 1 }, { unique: true }],
    ["rewards", { rewardKey: 1 }, { unique: true }],
    ["rewards", { type: 1, day: 1 }, {}],
    ["reward_claims", { userId: 1, claimKey: 1 }, { unique: true }],
    ["reward_claims", { userId: 1, claimedAt: -1 }, {}],
    ["admin_users", { usernameLower: 1 }, { unique: true }],
    ["admin_users", { emailLower: 1 }, { unique: true }],
    ["admin_roles", { roleKey: 1 }, { unique: true }],
    ["admin_audit_logs", { createdAt: -1 }, {}],
    ["admin_audit_logs", { adminId: 1, createdAt: -1 }, {}],
    ["admin_audit_logs", { action: 1, createdAt: -1 }, {}],
    ["reported_players", { status: 1, createdAt: -1 }, {}],
    ["reported_players", { matchId: 1 }, {}],
    ["reports", { status: 1, createdAt: -1 }, {}],
    ["platform_settings", { key: 1 }, { unique: true }],
    ["rtc_signals", { channelKey: 1, toUserId: 1, createdAt: 1 }, {}],
    ["rtc_signals", { createdAt: 1 }, { expireAfterSeconds: 180 }],
    ["rtc_presence", { channelKey: 1, userId: 1 }, { unique: true }],
    ["rtc_presence", { updatedAt: 1 }, { expireAfterSeconds: 60 }],
    ["spin_history", { userId: 1, dateKey: 1 }, { unique: true }],
    ["spin_history", { userId: 1, spunAt: -1 }, {}],
    ["tournaments", { tournamentId: 1 }, { unique: true }],
    ["tournaments", { status: 1, createdAt: -1 }, {}],
    ["promo_codes", { code: 1 }, { unique: true }],
    ["promo_redemptions", { code: 1, userId: 1 }, { unique: true }],
    ["season_pass_claims", { userId: 1, claimKey: 1 }, { unique: true }],
    ["clubs", { clubId: 1 }, { unique: true }],
    ["clubs", { tag: 1 }, { unique: true }],
    ["clubs", { "members.userId": 1 }, {}],
    ["clubs", { totalTrophies: -1 }, {}],
    ["club_messages", { clubId: 1, createdAt: -1 }, {}],
    ["chest_claims", { userId: 1, chestIndex: 1 }, { unique: true }],
    ["global_chat_messages", { createdAt: -1 }, {}],
    ["direct_messages", { pairKey: 1, createdAt: -1 }, {}],
  ];

  global._ludoRoyalIndexesPromise = (async () => {
    try {
      for (const [col, keys, opts] of specs) {
        await db.collection(col).createIndex(keys, opts);
      }
      global._ludoRoyalIndexesReadyV2 = true;
    } catch (err) {
      console.error("[MongoDB] Index creation warning:", err.message);
    } finally {
      global._ludoRoyalIndexesPromise = null;
    }
  })();

  return global._ludoRoyalIndexesPromise;
}

export async function getDb() {
  const client = await getClientPromise();
  const db = client.db(getDbName());
  // On Vercel serverless, indexes are already provisioned on Atlas — skip 60+ cold-start round-trips!
  if (process.env.VERCEL !== "1") {
    await ensureIndexes(db);
  }
  return db;
}

export async function checkDbHealth() {
  try {
    const db = await getDb();
    await db.command({ ping: 1 });
    return { ok: true, dbName: getDbName() };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

const clientPromise = {
  then(resolve, reject) {
    return getClientPromise().then(resolve, reject);
  },
};

export default clientPromise;
