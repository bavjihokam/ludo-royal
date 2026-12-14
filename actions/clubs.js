"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
  createClub,
  deleteClubMessage,
  getUserClub,
  joinClub,
  leaveClub,
  postClubMessage,
} from "@/lib/club-service";
import { checkRateLimit } from "@/lib/rate-limit";

export async function createClubAction({ name, tag, emblem, description }) {
  try {
    const user = await requireUser();
    const res = await createClub({ user, name, tag, emblem, description });
    if (res.ok) revalidatePath("/clubs");
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}

export async function joinClubAction(clubId) {
  try {
    const user = await requireUser();
    const res = await joinClub({ user, clubId });
    if (res.ok) revalidatePath("/clubs");
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Please sign in first." : err.message };
  }
}

export async function leaveClubAction() {
  try {
    const user = await requireUser();
    const res = await leaveClub({ userId: user.id });
    if (res.ok) revalidatePath("/clubs");
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function postClubMessageAction(clubId, text) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`club_chat:${user.id}`, 15, 30_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Chat rate limit." };
    const res = await postClubMessage({ user, clubId, text });
    if (res.ok) revalidatePath("/clubs");
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function deleteClubMessageAction(messageId) {
  try {
    const user = await requireUser();
    const res = await deleteClubMessage({ userId: user.id, messageId });
    if (res.ok) revalidatePath("/clubs");
    return res;
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function refreshMyClubAction() {
  try {
    const user = await requireUser();
    const club = await getUserClub(user.id);
    return { ok: true, club };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
