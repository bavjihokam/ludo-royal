// Validation & Sanitization Utilities + Original Avatar Catalog

export const AVATARS = [
  { id: "crown", label: "Royal Crown", emoji: "👑", bg: "from-amber-400 to-yellow-600" },
  { id: "lion", label: "Golden Lion", emoji: "🦁", bg: "from-orange-500 to-amber-700" },
  { id: "dragon", label: "Crimson Dragon", emoji: "🐉", bg: "from-red-500 to-rose-800" },
  { id: "tiger", label: "Royal Tiger", emoji: "🐯", bg: "from-amber-500 to-orange-700" },
  { id: "eagle", label: "Sky Falcon", emoji: "🦅", bg: "from-sky-500 to-blue-800" },
  { id: "knight", label: "Chess Knight", emoji: "♞", bg: "from-indigo-500 to-purple-800" },
  { id: "gem", label: "Sapphire Gem", emoji: "💎", bg: "from-cyan-400 to-blue-700" },
  { id: "phoenix", label: "Flame Star", emoji: "🔥", bg: "from-rose-500 to-orange-600" },
  { id: "wolf", label: "Night Wolf", emoji: "🐺", bg: "from-slate-500 to-slate-800" },
  { id: "shield", label: "Paladin Shield", emoji: "🛡️", bg: "from-emerald-500 to-teal-800" },
];

export function getAvatarMeta(avatarId) {
  return AVATARS.find((a) => a.id === avatarId) || AVATARS[0];
}

export function validateUsername(username) {
  if (typeof username !== "string") return { ok: false, error: "Username is required." };
  const clean = username.trim();
  if (clean.length < 3 || clean.length > 20) {
    return { ok: false, error: "Username must be 3 to 20 characters long." };
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(clean)) {
    return { ok: false, error: "Username may only contain letters, numbers, _, ., and -." };
  }
  return { ok: true, value: clean };
}

export function validateEmail(email) {
  if (typeof email !== "string") return { ok: false, error: "Email is required." };
  const clean = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 120) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  return { ok: true, value: clean };
}

export function validatePassword(password) {
  if (typeof password !== "string") return { ok: false, error: "Password is required." };
  if (password.length < 6 || password.length > 72) {
    return { ok: false, error: "Password must be 6 to 72 characters." };
  }
  return { ok: true, value: password };
}

export function validateRoomCode(code) {
  if (typeof code !== "string") return { ok: false, error: "Room code is required." };
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length !== 6) {
    return { ok: false, error: "Room code must be 6 letters/numbers." };
  }
  return { ok: true, value: clean };
}

export function validateAvatar(avatarId) {
  const valid = AVATARS.some((a) => a.id === avatarId);
  return valid ? avatarId : "crown";
}

export function sanitizeText(str, maxLen = 200) {
  if (typeof str !== "string") return "";
  return str.replace(/[<>]/g, "").trim().slice(0, maxLen);
}
