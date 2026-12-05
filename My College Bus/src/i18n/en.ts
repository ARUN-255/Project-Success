export const en = {
  appName: "My College Bus",
  splashTagline: "Never miss your bus again.",
  liveNow: "Live now",
  langTitleEn: "Pick your language",
  langTitleTa: "உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்",
  langEnglishTitle: "English",
  langEnglishSub: "Use the app in English",
  langTamilTitle: "தமிழ்",
  langTamilSub: "தமிழில் பயன்படுத்தவும்",
  continueBtn: "Continue",
  langChangeLater: "You can change this later in Settings.",
  homeTitle: "Home",
} as const;

export type TranslationKeys = keyof typeof en;