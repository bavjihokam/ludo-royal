"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getMysteryChestStatus, openNextMysteryChest } from "@/lib/chest-service";

export async function openMysteryChestAction() {
  try {
    const user = await requireUser();
    const res = await openNextMysteryChest(user.id);
    if (res.ok) {
      revalidatePath("/rewards");
      revalidatePath("/wallet");
    }
    const nextStatus = await getMysteryChestStatus(user.id);
    return { ...res, status: nextStatus };
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}
