import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { getSavedLanguage, saveLanguage } from "../utils/session";
import { en, type TranslationKeys } from "./en";
import { ta } from "./ta";

export type AppLanguage = "en" | "ta";

type LanguageContextValue = {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  t: (key: TranslationKeys) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => getSavedLanguage() ?? "en");

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    saveLanguage(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  const t = useCallback(
    (key: TranslationKeys) => (lang === "ta" ? ta[key] : en[key]),
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: "en",
      setLang: () => undefined,
      t: (key) => en[key],
    };
  }
  return ctx;
}
