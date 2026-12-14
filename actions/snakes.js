"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { creditGameCoins } from "@/lib/wallet-service";
import { checkRateLimit } from "@/lib/rate-limit";

export async function recordSnakesWinAction({ mode = "ai" } = {}) {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, guestOnly: true };
    if (mode !== "ai") return { ok: true, coins: 0 };

    const rl = checkRateLimit(`snakes_win:${user.id}`, 6, 3600_000);
    if (!rl.ok) return { ok: true, coins: 0, note: "Hourly bonus cap reached" };

    const coins = 75;
    await creditGameCoins({
      userId: user.id,
      type: "match_win",
      amount: coins,
      referenceId: `snakes_${Date.now()}`,
      description: "Snakes & Ladders Victory Bonus (VS Computer)",
    });

    revalidatePath("/wallet");
    return { ok: true, coins };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
