// Admin Live Ops Service — Global Announcement Ticker & Maintenance Mode (JavaScript Only)
import { getDb } from "./mongodb.js";

const DEFAULT_LIVE_OPS = {
  announcementEnabled: false,
  announcementText: "",
  announcementTone: "gold", // gold | emerald | purple | red
  announcementLink: "",
  maintenanceMode: false,
  maintenanceMessage: "Ludo Royal is receiving a quick royal upgrade. We'll be back in a few minutes!",
  updatedAt: null,
  updatedBy: null,
};

let cachedOps = null;
let cachedAt = 0;

export function invalidateLiveOpsCache() {
  cachedOps = null;
  cachedAt = 0;
}

export async function getLiveOpsConfig() {
  const now = Date.now();
  if (cachedOps && now - cachedAt < 15_000) {
    return cachedOps;
  }
  try {
    const db = await getDb();
    const doc = await db.collection("platform_settings").findOne({ key: "live_ops" });
    cachedOps = {
      ...DEFAULT_LIVE_OPS,
      ...(doc || {}),
      updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    };
    delete cachedOps._id;
    cachedAt = now;
    return cachedOps;
  } catch {
    return DEFAULT_LIVE_OPS;
  }
}

export async function saveLiveOpsConfig(updates, adminUsername = "admin") {
  const db = await getDb();
  const now = new Date();
  const payload = {
    key: "live_ops",
    announcementEnabled: Boolean(updates.announcementEnabled),
    announcementText: String(updates.announcementText || "").trim().slice(0, 200),
    announcementTone: ["gold", "emerald", "purple", "red"].includes(updates.announcementTone)
      ? updates.announcementTone
      : "gold",
    announcementLink: String(updates.announcementLink || "").trim().slice(0, 120),
    maintenanceMode: Boolean(updates.maintenanceMode),
    maintenanceMessage:
      String(updates.maintenanceMessage || "").trim().slice(0, 260) ||
      DEFAULT_LIVE_OPS.maintenanceMessage,
    updatedBy: adminUsername,
    updatedAt: now,
  };

  await db
    .collection("platform_settings")
    .updateOne({ key: "live_ops" }, { $set: payload }, { upsert: true });
  invalidateLiveOpsCache();
  return payload;
}
