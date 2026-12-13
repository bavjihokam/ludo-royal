// Player XP, Levels & Achievement Badges Engine (JavaScript Only)

export const BADGE_CATALOG = [
  {
    key: "first_win",
    icon: "👑",
    name: "First Crown",
    desc: "Win your first ranked match",
  },
  {
    key: "veteran_10",
    icon: "🔥",
    name: "Arena Veteran",
    desc: "Complete 10 ranked matches",
  },
  {
    key: "champion_10",
    icon: "🏆",
    name: "Royal Champion",
    desc: "Win 10 ranked matches",
  },
  {
    key: "capture_hunter",
    icon: "⚔️",
    name: "Capture Hunter",
    desc: "Capture 10 opponent tokens",
  },
  {
    key: "capture_king",
    icon: "🗡️",
    name: "Capture King",
    desc: "Capture 50 opponent tokens",
  },
  {
    key: "sharpshooter",
    icon: "🎯",
    name: "Sharpshooter",
    desc: "Maintain 60%+ win rate (5+ matches)",
  },
  {
    key: "lucky_spinner",
    icon: "🎡",
    name: "Lucky Spinner",
    desc: "Spin the Daily Royal Wheel",
  },
  {
    key: "tourney_champ",
    icon: "🥇",
    name: "Cup Champion",
    desc: "Win a Royal Knockout Tournament",
  },
];

const RANK_TITLES = [
  { minLevel: 1, title: "Royal Novice" },
  { minLevel: 3, title: "Board Squire" },
  { minLevel: 6, title: "Crimson Knight" },
  { minLevel: 10, title: "Dice Baron" },
  { minLevel: 15, title: "Arena Viscount" },
  { minLevel: 22, title: "Imperial Duke" },
  { minLevel: 30, title: "Grandmaster" },
  { minLevel: 40, title: "Royal Emperor" },
  { minLevel: 50, title: "Ludo Legend" },
];

export function xpRequiredForLevel(level) {
  const lv = Math.max(1, Number(level) || 1);
  return Math.round(120 * lv + 30 * (lv - 1) * (lv - 1));
}

export function getLevelProgress(totalXp = 0) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  let remaining = xp;

  while (level < 50) {
    const needed = xpRequiredForLevel(level);
    if (remaining < needed) {
      break;
    }
    remaining -= needed;
    level += 1;
  }

  const nextLevelXp = level >= 50 ? xpRequiredForLevel(50) : xpRequiredForLevel(level);
  const pct = level >= 50 ? 100 : Math.min(100, Math.round((remaining / nextLevelXp) * 100));

  let rankTitle = RANK_TITLES[0].title;
  for (const r of RANK_TITLES) {
    if (level >= r.minLevel) rankTitle = r.title;
  }

  return {
    totalXp: xp,
    level,
    rankTitle,
    currentLevelXp: remaining,
    nextLevelXp,
    progressPct: pct,
  };
}

export function computeUnlockedBadges({ stats = {}, existingBadges = [], extras = {} } = {}) {
  const set = new Set(Array.isArray(existingBadges) ? existingBadges : []);
  const wins = Number(stats.wins || 0);
  const matches = Number(stats.matches || 0);
  const captures = Number(stats.captures || 0);
  const winRate = Number(stats.winRate || 0);

  if (wins >= 1) set.add("first_win");
  if (matches >= 10) set.add("veteran_10");
  if (wins >= 10) set.add("champion_10");
  if (captures >= 10) set.add("capture_hunter");
  if (captures >= 50) set.add("capture_king");
  if (matches >= 5 && winRate >= 60) set.add("sharpshooter");
  if (extras.spunWheel) set.add("lucky_spinner");
  if (extras.wonTournament) set.add("tourney_champ");

  return Array.from(set);
}
