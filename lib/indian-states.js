// Indian States & Union Territories Badge List (JavaScript Only)

export const INDIAN_STATES = [
  { code: "", label: "Select State (Optional)", short: "" },
  { code: "RJ", label: "🇮🇳 Rajasthan", short: "🇮🇳 RJ" },
  { code: "UP", label: "🇮🇳 Uttar Pradesh", short: "🇮🇳 UP" },
  { code: "MH", label: "🇮🇳 Maharashtra", short: "🇮🇳 MH" },
  { code: "DL", label: "🇮🇳 Delhi NCR", short: "🇮🇳 DL" },
  { code: "GJ", label: "🇮🇳 Gujarat", short: "🇮🇳 GJ" },
  { code: "MP", label: "🇮🇳 Madhya Pradesh", short: "🇮🇳 MP" },
  { code: "BR", label: "🇮🇳 Bihar", short: "🇮🇳 BR" },
  { code: "HR", label: "🇮🇳 Haryana", short: "🇮🇳 HR" },
  { code: "PB", label: "🇮🇳 Punjab", short: "🇮🇳 PB" },
  { code: "WB", label: "🇮🇳 West Bengal", short: "🇮🇳 WB" },
  { code: "KA", label: "🇮🇳 Karnataka", short: "🇮🇳 KA" },
  { code: "TN", label: "🇮🇳 Tamil Nadu", short: "🇮🇳 TN" },
  { code: "TS", label: "🇮🇳 Telangana", short: "🇮🇳 TS" },
  { code: "AP", label: "🇮🇳 Andhra Pradesh", short: "🇮🇳 AP" },
  { code: "KL", label: "🇮🇳 Kerala", short: "🇮🇳 KL" },
  { code: "OD", label: "🇮🇳 Odisha", short: "🇮🇳 OD" },
  { code: "JH", label: "🇮🇳 Jharkhand", short: "🇮🇳 JH" },
  { code: "CG", label: "🇮🇳 Chhattisgarh", short: "🇮🇳 CG" },
  { code: "UK", label: "🇮🇳 Uttarakhand", short: "🇮🇳 UK" },
  { code: "HP", label: "🇮🇳 Himachal Pradesh", short: "🇮🇳 HP" },
  { code: "AS", label: "🇮🇳 Assam", short: "🇮🇳 AS" },
  { code: "JK", label: "🇮🇳 Jammu & Kashmir", short: "🇮🇳 JK" },
  { code: "GA", label: "🇮🇳 Goa", short: "🇮🇳 GA" },
];

export function formatStateBadge(code) {
  if (!code) return "";
  const hit = INDIAN_STATES.find((s) => s.code === String(code).toUpperCase());
  return hit ? hit.short : "";
}
