"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  claimAchievementForUser,
  claimDailyRewardForUser,
} from "@/lib/rewards-service";
import { checkRateLimit } from "@/lib/rate-limit";

export async function claimDailyRewardAction() {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`daily_claim:${user.id}`, 10, 60_000);
    if (!rl.ok) return { ok: false, error: "Too many claim attempts. Please wait." };

    const res = await claimDailyRewardForUser(user.id);
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
      revalidatePath("/");
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message,
    };
  }
}

export async function claimAchievementAction(rewardKey) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`ach_claim:${user.id}`, 15, 60_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Please try again." };

    const res = await claimAchievementForUser(user.id, rewardKey);
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
    }
    return res;
  } catch (err) {
    return {
      ok: false,
      error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message,
    };
  }
}
