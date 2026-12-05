import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { en, type TranslationKeys } from "./en";
import { ta } from "./ta";

export type Language = "en" | "ta";

const LANGUAGE_KEY = "@my_college_bus_language";

type LanguageContextType = {
  lang: Language;
  isLoaded: boolean;
  hasSavedLanguage: boolean;
  setLanguage: (lang: Language) => Promise<void>;
  t: (key: TranslationKeys) => string;
};

const LanguageContext = createContext<LanguageContextType | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>("en");
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasSavedLanguage, setHasSavedLanguage] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LANGUAGE_KEY)
      .then((saved) => {
        if (!active) return;
        if (saved === "en" || saved === "ta") {
          setLangState(saved);
          setHasSavedLanguage(true);
        } else {
          setHasSavedLanguage(false);
        }
      })
      .catch(() => {
        if (active) setHasSavedLanguage(false);
      })
      .finally(() => {
        if (active) setIsLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const setLanguage = async (nextLang: Language) => {
    setLangState(nextLang);
    setHasSavedLanguage(true);
    await AsyncStorage.setItem(LANGUAGE_KEY, nextLang);
  };

  const t = (key: TranslationKeys): string => {
    const dict = lang === "ta" ? ta : en;
    return dict[key] ?? en[key];
  };

  return (
    <LanguageContext.Provider
      value={{ lang, isLoaded, hasSavedLanguage, setLanguage, t }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return ctx;
}