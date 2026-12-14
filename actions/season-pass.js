"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { claimSeasonTierReward } from "@/lib/season-pass-service";

export async function claimSeasonRewardAction(tier, track = "free") {
  try {
    const user = await requireUser();
    const res = await claimSeasonTierReward({ userId: user.id, tier, track });
    if (res.ok) {
      revalidatePath("/season-pass");
      revalidatePath("/wallet");
    }
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}
