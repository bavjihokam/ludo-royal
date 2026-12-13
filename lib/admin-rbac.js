// Role-Based Access Control (RBAC) for Ludo Royal Super Admin Panel

export const ADMIN_ROLE_DEFS = {
  SUPER_ADMIN: {
    roleKey: "SUPER_ADMIN",
    label: "Super Admin",
    description: "Full unrestricted administrative access across all modules.",
    permissions: [
      "dashboard:view",
      "users:view",
      "users:manage",
      "matches:view",
      "matches:watch",
      "matches:moderate",
      "matches:replay",
      "test_rooms:manage",
      "dice_testing:manage",
      "payments:view",
      "payments:refund",
      "rewards:view",
      "rewards:manage",
      "store:view",
      "store:manage",
      "reports:view",
      "reports:manage",
      "roles:manage",
      "settings:manage",
      "notifications:send",
      "audit:view",
    ],
  },
  GAME_ADMIN: {
    roleKey: "GAME_ADMIN",
    label: "Game Admin",
    description: "Live match monitoring, spectator mode, moderation, replays, and game reports.",
    permissions: [
      "dashboard:view",
      "matches:view",
      "matches:watch",
      "matches:moderate",
      "matches:replay",
      "reports:view",
      "reports:manage",
      "audit:view",
    ],
  },
  SUPPORT_ADMIN: {
    roleKey: "SUPPORT_ADMIN",
    label: "Support Admin",
    description: "User support, player account moderation, complaint handling, and announcements.",
    permissions: [
      "dashboard:view",
      "users:view",
      "users:manage",
      "reports:view",
      "reports:manage",
      "rewards:view",
      "notifications:send",
    ],
  },
  PAYMENT_ADMIN: {
    roleKey: "PAYMENT_ADMIN",
    label: "Payment Admin",
    description: "UPI payment verification, payment reports, refunds, and premium store management.",
    permissions: [
      "dashboard:view",
      "payments:view",
      "payments:refund",
      "store:view",
      "store:manage",
      "audit:view",
    ],
  },
  TEST_ADMIN: {
    roleKey: "TEST_ADMIN",
    label: "Test Admin",
    description:
      "Custom TEST MODE rooms and Test Dice Controls ONLY. Strictly blocked from public matches.",
    permissions: [
      "dashboard:view",
      "test_rooms:manage",
      "dice_testing:manage",
      "matches:watch_test",
    ],
  },
};

export const VALID_ADMIN_ROLES = Object.keys(ADMIN_ROLE_DEFS);

export function getRolePermissions(roleKey) {
  return ADMIN_ROLE_DEFS[roleKey]?.permissions || [];
}

export function hasPermission(adminUser, permission) {
  if (!adminUser || !adminUser.roleKey) return false;
  if (adminUser.roleKey === "SUPER_ADMIN") return true;
  const perms = getRolePermissions(adminUser.roleKey);
  return perms.includes(permission);
}

export function canWatchMatch(adminUser, matchDoc) {
  if (!adminUser) return false;
  if (hasPermission(adminUser, "matches:watch")) return true;
  if (matchDoc?.isTestRoom && hasPermission(adminUser, "matches:watch_test")) return true;
  return false;
}
