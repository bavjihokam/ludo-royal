"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { translate } from "@/lib/i18n";

const LangContext = createContext({
  lang: "en",
  setLang: () => {},
  toggleLang: () => {},
  t: (k) => k,
});

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("lr_lang");
      if (saved === "hi" || saved === "en") setLangState(saved);
    } catch {
      // ignore
    }
  }, []);

  function setLang(next) {
    const clean = next === "hi" ? "hi" : "en";
    setLangState(clean);
    try {
      localStorage.setItem("lr_lang", clean);
    } catch {
      // ignore
    }
  }

  function toggleLang() {
    setLang(lang === "en" ? "hi" : "en");
  }

  const t = (key) => translate(lang, key);

  return (
    <LangContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
