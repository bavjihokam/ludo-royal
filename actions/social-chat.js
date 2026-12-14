"use server";

import { revalidatePath } from "next/cache";
import { requireSessionFast, requireUser } from "@/lib/auth";
import {
  deleteGlobalMessage,
  getDirectMessages,
  getRecentGlobalMessages,
  postGlobalMessage,
  sendDirectMessage,
} from "@/lib/social-chat-service";
import { checkRateLimit } from "@/lib/rate-limit";

export async function fetchGlobalChatAction() {
  try {
    const messages = await getRecentGlobalMessages(35);
    return { ok: true, messages };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function postGlobalChatAction(text) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`gchat:${user.id}`, 12, 30_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Global chat rate limit." };
    const res = await postGlobalMessage({ user, text });
    if (res.ok) revalidatePath("/lobby");
    return res;
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Sign in to chat." : err.message };
  }
}

export async function deleteGlobalChatAction(messageId) {
  try {
    const user = await requireSessionFast();
    return await deleteGlobalMessage({ userId: user.id, messageId });
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function fetchFriendDmAction(friendId) {
  try {
    const user = await requireSessionFast();
    const messages = await getDirectMessages(user.id, friendId, 40);
    return { ok: true, messages };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function sendFriendDmAction(friendId, text) {
  try {
    const user = await requireUser();
    const rl = checkRateLimit(`dm:${user.id}`, 15, 30_000);
    if (!rl.ok) return { ok: false, error: "Slow down! Message rate limit." };
    return await sendDirectMessage({ user, friendId, text });
  } catch (err) {
    return { ok: false, error: err.message === "AUTH_REQUIRED" ? "Sign in first." : err.message };
  }
}
