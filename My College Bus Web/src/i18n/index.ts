import { en, type TranslationKeys } from "./en";
import { ta } from "./ta";

export type Language = "en" | "ta";

let currentLanguage: Language = "en";

export function getLanguage(): Language {
  return currentLanguage;
}

export function setLanguage(lang: Language): void {
  currentLanguage = lang;
}

export function t(key: TranslationKeys, lang: Language = currentLanguage): string {
  const dict = lang === "ta" ? ta : en;
  return dict[key] ?? en[key];
}
