import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";
import { en, type TranslationKey } from "./en";
import { ta } from "./ta";

export type Language = "en" | "ta";

const LANG_STORAGE_KEY = "my_bus_tracker_language";
const dictionaries = { en, ta };

export function translate(key: TranslationKey, lang: Language): string {
  return dictionaries[lang][key];
}

type LanguageContextValue = {
  language: Language | null;
  isLoaded: boolean;
  setLanguage: (lang: Language) => Promise<void>;
  clearLanguage: () => Promise<void>;
  t: (key: TranslationKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(LANG_STORAGE_KEY)
      .then((saved) => {
        if (saved === "en" || saved === "ta") {
          setLanguageState(saved);
        }
      })
      .finally(() => setIsLoaded(true));
  }, []);

  const setLanguage = async (lang: Language) => {
    await AsyncStorage.setItem(LANG_STORAGE_KEY, lang);
    setLanguageState(lang);
  };

  const clearLanguage = async () => {
    await AsyncStorage.removeItem(LANG_STORAGE_KEY);
    setLanguageState(null);
  };

  const t = (key: TranslationKey) => translate(key, language ?? "en");

  return (
    <LanguageContext.Provider
      value={{ language, isLoaded, setLanguage, clearLanguage, t }}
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