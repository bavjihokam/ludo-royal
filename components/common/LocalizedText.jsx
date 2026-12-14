"use client";

import { useLang } from "./LanguageProvider";

export default function LocalizedText({ k, fallback = "" }) {
  const { t } = useLang();
  const value = t(k);
  return <>{value === k && fallback ? fallback : value}</>;
}
