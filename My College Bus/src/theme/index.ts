export const colors = {
  deepOrange: "#FF5A1F",
  brightOrange: "#FF8A00",
  goldenYellow: "#FFC21A",
  electricBlue: "#2B2FD0",
  deepNavy: "#1B1450",
  white: "#FFFFFF",
  whiteSoft: "rgba(255, 255, 255, 0.95)",
  softGrey: "#F3F1FB",
  borderLight: "#E8E6F2",
  borderRadio: "#D3CDE6",
  textPrimary: "#1B1450",
  textSecondary: "#6B6790",
  error: "#E5384F",
  errorBg: "#FFF1F2",
  errorBorder: "#FECDD3",
  blueGlow: "rgba(43, 47, 208, 0.25)",
  livePillBg: "rgba(27, 20, 80, 0.80)",
  livePillBorder: "rgba(255, 255, 255, 0.25)",
  textShadow: "rgba(0, 0, 0, 0.20)",
} as const;

export const gradients = {
  sunrise: {
    colors: ["#FF5A1F", "#FF8A00", "#FFC21A"] as const,
    locations: [0, 0.55, 1] as const,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
  button: {
    colors: ["#FF5A1F", "#FF8A00"] as const,
    start: { x: 0, y: 0 },
    end: { x: 1, y: 1 },
  },
} as const;

export const fonts = {
  headingSemiBold: "BalooThambi2_600SemiBold",
  headingBold: "BalooThambi2_700Bold",
  headingExtraBold: "BalooThambi2_800ExtraBold",
  bodyEn: "PlusJakartaSans_600SemiBold",
  bodyTa: "HindMadurai_600SemiBold",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  pageMargin: 24,
} as const;

export const radii = {
  badge: 20,
  collegeCard: 24,
  card: 28,
  button: 28,
  sheet: 32,
  logo: 36,
  pill: 9999,
} as const;

export const typography = {
  display: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -0.8,
  },
  headline: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 34,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  studentName: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  badgeTitle: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  cardTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  collegeTitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.2,
  },
  bodyLg: {
    fontFamily: fonts.bodyEn,
    fontSize: 18,
    lineHeight: 25,
  },
  bodyMd: {
    fontFamily: fonts.bodyEn,
    fontSize: 15,
    lineHeight: 21,
  },
  buttonLabel: {
    fontFamily: fonts.bodyEn,
    fontSize: 16,
    lineHeight: 22,
  },
  caption: {
    fontFamily: fonts.bodyEn,
    fontSize: 15,
    lineHeight: 20,
  },
} as const;

export const shadows = {
  soft: {
    shadowColor: "#1B1450",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  logo: {
    shadowColor: "#1B1450",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
    elevation: 10,
  },
  sheet: {
    shadowColor: "#1B1450",
    shadowOffset: { width: 0, height: -12 },
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 12,
  },
  orangeGlow: {
    shadowColor: "#FF5A1F",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 8,
  },
  blueGlow: {
    shadowColor: "#2B2FD0",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 5,
  },
  errorGlow: {
    shadowColor: "#E5384F",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 5,
  },
} as const;

export const gradientTextShadow = {
  textShadowColor: colors.textShadow,
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 8,
} as const;