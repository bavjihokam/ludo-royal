// Idempotent Default Data Initializer for Roles, Super Admin, Rewards & Premium Store
import bcrypt from "bcryptjs";
import { getDb } from "./mongodb.js";
import { ADMIN_ROLE_DEFS } from "./admin-rbac.js";

export const DEFAULT_REWARDS = [
  { rewardKey: "daily_day_1", type: "daily", day: 1, title: "Day 1 Check-In", coins: 150, description: "Daily login bonus", active: true },
  { rewardKey: "daily_day_2", type: "daily", day: 2, title: "Day 2 Streak", coins: 250, description: "2-day streak reward", active: true },
  { rewardKey: "daily_day_3", type: "daily", day: 3, title: "Day 3 Royal Pouch", coins: 400, description: "3-day streak reward", active: true },
  { rewardKey: "daily_day_4", type: "daily", day: 4, title: "Day 4 Crown Chest", coins: 550, description: "4-day streak reward", active: true },
  { rewardKey: "daily_day_5", type: "daily", day: 5, title: "Day 5 Treasure", coins: 750, description: "5-day streak reward", active: true },
  { rewardKey: "daily_day_6", type: "daily", day: 6, title: "Day 6 Vault", coins: 1000, description: "6-day streak reward", active: true },
  { rewardKey: "daily_day_7", type: "daily", day: 7, title: "Day 7 Grand Jackpot", coins: 2000, description: "7-day royal streak jackpot!", active: true },
  { rewardKey: "welcome_bonus", type: "welcome", day: 0, title: "Royal Welcome Bonus", coins: 1000, description: "Free demo coins for new players", active: true },
  { rewardKey: "referral_bonus", type: "referral", day: 0, title: "Friend Referral Bonus", coins: 500, description: "Reward for inviting a new player", active: true },
  { rewardKey: "ach_first_match", type: "achievement", day: 0, title: "First Arena Battle", coins: 300, description: "Complete your first Ludo match", active: true, targetStat: "matches", targetValue: 1 },
  { rewardKey: "ach_first_win", type: "achievement", day: 0, title: "First Royal Victory", coins: 500, description: "Win your first Ludo match", active: true, targetStat: "wins", targetValue: 1 },
  { rewardKey: "ach_capture_5", type: "achievement", day: 0, title: "Capture Hunter", coins: 600, description: "Capture 5 opponent tokens", active: true, targetStat: "captures", targetValue: 5 },
  { rewardKey: "ach_champion_5", type: "achievement", day: 0, title: "Royal Champion", coins: 1500, description: "Win 5 ranked matches", active: true, targetStat: "wins", targetValue: 5 },
];

export const DEFAULT_COIN_PACKS = [
  {
    productId: "coins_pack_500",
    name: "500 Royal Coins",
    category: "coin_pack",
    description: "Starter Royal Coin pack for matches, tournaments & in-game store cosmetics. Virtual coins only (no cashout).",
    priceInr: 10,
    coinsAmount: 500,
    previewData: { badge: "🪙", bonusTag: "STARTER" },
    active: true,
    featured: false,
  },
  {
    productId: "coins_pack_3000",
    name: "3,000 Royal Coins",
    category: "coin_pack",
    description: "Popular Coin Pouch with +20% bonus coins for tournaments, tables & store skins. Virtual coins only.",
    priceInr: 49,
    coinsAmount: 3000,
    previewData: { badge: "💰", bonusTag: "+20% BONUS" },
    active: true,
    featured: true,
  },
  {
    productId: "coins_pack_7500",
    name: "7,500 Royal Coins",
    category: "coin_pack",
    description: "Best Value Royal Chest with +50% bonus coins! Spend on skins, boards & knockout cups. Virtual coins only.",
    priceInr: 99,
    coinsAmount: 7500,
    previewData: { badge: "👑", bonusTag: "BEST VALUE" },
    active: true,
    featured: true,
  },
  {
    productId: "coins_pack_20000",
    name: "20,000 Royal Coins",
    category: "coin_pack",
    description: "Emperor Mega Vault with 2x bonus coins for ultimate Ludo Royal customization & cups. Virtual coins only.",
    priceInr: 199,
    coinsAmount: 20000,
    previewData: { badge: "💎", bonusTag: "2X MEGA VAULT" },
    active: true,
    featured: true,
  },
];

export const DEFAULT_STORE_PRODUCTS = [
  ...DEFAULT_COIN_PACKS,
  {
    productId: "skin_token_gold",
    name: "Imperial Gold Tokens",
    category: "token_skin",
    description: "Pure metallic gold finish with luminous aura for all four tokens. 100% cosmetic.",
    priceInr: 49,
    priceCoins: 1200,
    previewData: { style: "gold", accent: "#F59E0B", badge: "✨" },
    active: true,
    featured: true,
  },
  {
    productId: "skin_token_neon",
    name: "Cyber Neon Tokens",
    category: "token_skin",
    description: "Electric neon-rimmed tokens designed for high-contrast night arenas. 100% cosmetic.",
    priceInr: 79,
    previewData: { style: "neon", accent: "#22D3EE", badge: "⚡" },
    active: true,
    featured: false,
  },
  {
    productId: "skin_dice_obsidian",
    name: "Obsidian Gold Dice",
    category: "dice_skin",
    description: "Matte obsidian die with gleaming 24K gold pips. Purely visual, zero RNG effect.",
    priceInr: 59,
    previewData: { style: "obsidian", bg: "#0F172A", pip: "#F8C856", badge: "🎲" },
    active: true,
    featured: true,
  },
  {
    productId: "skin_dice_emerald",
    name: "Emerald Crystal Dice",
    category: "dice_skin",
    description: "Translucent jade die with ivory pips. Cosmetic skin only.",
    priceInr: 59,
    previewData: { style: "emerald", bg: "#065F46", pip: "#ECFDF5", badge: "💚" },
    active: true,
    featured: false,
  },
  {
    productId: "theme_board_midnight",
    name: "Midnight Palace Board",
    category: "board_theme",
    description: "Deep obsidian marble board with burnished gold trim for sleek night sessions.",
    priceInr: 99,
    previewData: { style: "midnight", boardBg: "#111827", cellBg: "#1E293B", badge: "🏰" },
    active: true,
    featured: true,
  },
  {
    productId: "theme_board_emerald",
    name: "Emerald Velvet Board",
    category: "board_theme",
    description: "Classic royal tournament green felt surface with ivory paths.",
    priceInr: 89,
    previewData: { style: "velvet", boardBg: "#064E3B", cellBg: "#F0FDF4", badge: "👑" },
    active: true,
    featured: false,
  },
  {
    productId: "avatar_emperor",
    name: "Emperor Avatar Pack",
    category: "avatar",
    description: "Unlock the exclusive Royal Emperor crest avatar.",
    priceInr: 39,
    previewData: { avatarId: "crown", emoji: "🤴", badge: "🤴" },
    active: true,
    featured: false,
  },
  {
    productId: "frame_gold_laurel",
    name: "Golden Laurel Frame",
    category: "profile_frame",
    description: "Animated shimmering gold border around your player avatar in lobbies and matches.",
    priceInr: 69,
    previewData: { style: "gold_laurel", ring: "ring-4 ring-amber-400 shadow-gold", badge: "🏅" },
    active: true,
    featured: false,
  },
  {
    productId: "anim_royal_fireworks",
    name: "Royal Fireworks Victory",
    category: "animation",
    description: "Celebratory golden starlight banner effect whenever you finish a token home.",
    priceInr: 79,
    previewData: { style: "fireworks", badge: "🎆" },
    active: true,
    featured: false,
  },
  {
    productId: "sub_vip_monthly",
    name: "Royal VIP Pass (30 Days)",
    category: "subscription",
    description: "30-day VIP badge, golden profile flair, priority support, and 2x daily demo coin check-in perks. Zero gameplay advantage.",
    priceInr: 149,
    durationDays: 30,
    previewData: { style: "vip", badge: "💎" },
    active: true,
    featured: true,
  },
];

export async function ensureDefaultPlatformData() {
  if (global._ludoRoyalDefaultsSeeded) return;

  try {
    const db = await getDb();
    // Fast single-query check for already-seeded production DBs (saves ~12 Atlas round-trips on cold start!)
    const existingSettings = await db
      .collection("platform_settings")
      .findOne({ key: "global" }, { projection: { defaultsSeededV3: 1 } });
    if (existingSettings?.defaultsSeededV3 === true) {
      global._ludoRoyalDefaultsSeeded = true;
      return;
    }

    global._ludoRoyalDefaultsSeeded = true;
    const now = new Date();

    // 1. Seed RBAC roles
    for (const def of Object.values(ADMIN_ROLE_DEFS)) {
      await db.collection("admin_roles").updateOne(
        { roleKey: def.roleKey },
        {
          $set: {
            label: def.label,
            description: def.description,
            permissions: def.permissions,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: now },
        },
        { upsert: true }
      );
    }

    // 2. Seed initial SUPER_ADMIN from env if no admin_users exist
    const adminCount = await db.collection("admin_users").countDocuments({});
    if (adminCount === 0) {
      const username = process.env.ADMIN_USERNAME || "royaladmin";
      const email = (process.env.ADMIN_EMAIL || "admin@ludoroyal.app").toLowerCase();
      const password = process.env.ADMIN_PASSWORD || "ChangeMeRoyal#2026";
      const passwordHash = await bcrypt.hash(password, 10);

      await db.collection("admin_users").insertOne({
        username,
        usernameLower: username.toLowerCase(),
        email,
        emailLower: email,
        passwordHash,
        roleKey: "SUPER_ADMIN",
        active: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      });
    }

    // 3. Seed default rewards if empty
    const rewardCount = await db.collection("rewards").countDocuments({});
    if (rewardCount === 0) {
      await db.collection("rewards").insertMany(
        DEFAULT_REWARDS.map((r) => ({ ...r, createdAt: now, updatedAt: now }))
      );
    }

    // 4. Seed default store products if empty, and always ensure Coin Packs exist on upgraded DBs
    const productCount = await db.collection("store_products").countDocuments({});
    if (productCount === 0) {
      await db.collection("store_products").insertMany(
        DEFAULT_STORE_PRODUCTS.map((p) => ({ ...p, createdAt: now, updatedAt: now }))
      );
    } else {
      for (const pack of DEFAULT_COIN_PACKS) {
        await db.collection("store_products").updateOne(
          { productId: pack.productId },
          { $setOnInsert: { ...pack, createdAt: now, updatedAt: now } },
          { upsert: true }
        );
      }
    }

    // 5. Seed default platform settings & mark v3 seeded for fast cold-start short-circuit
    await db.collection("platform_settings").updateOne(
      { key: "global" },
      {
        $set: { defaultsSeededV3: true, updatedAt: now },
        $setOnInsert: {
          key: "global",
          maintenanceMode: false,
          maintenanceMessage: "",
          announcementBanner: "",
          paymentProvider: process.env.PAYMENT_PROVIDER || "upi_sandbox",
          upiVpa: process.env.UPI_MERCHANT_VPA || "ludoroyal@upi",
          upiMerchantName: process.env.UPI_MERCHANT_NAME || "Ludo Royal Store",
          matchEntryDemoCoins: 50,
          matchWinDemoCoins: 150,
          updatedAt: now,
        },
      },
      { upsert: true }
    );
  } catch (err) {
    global._ludoRoyalDefaultsSeeded = false;
    console.error("[ensureDefaultPlatformData]", err.message);
  }
}
