export const en = {
  appName: "My College Bus",
  splash: "My College Bus — Splash (placeholder)",
  college: "College selection (placeholder)",
  login: "Login (placeholder)",
  home: "Home (placeholder)",
  track: "Live track (placeholder)",
  schedule: "Schedule (placeholder)",
  profile: "Profile (placeholder)",
  notFound: "Page not found",
} as const;

export type TranslationKeys = keyof typeof en;
