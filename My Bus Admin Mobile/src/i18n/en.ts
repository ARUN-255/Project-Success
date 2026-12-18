export const en = {
  appTitle: "My Bus Admin",
  comingSoon: "My Bus Admin: coming soon",
  notFoundTitle: "Page not found",
  goHome: "Go home",
} as const;

export type TranslationKeys = keyof typeof en;
