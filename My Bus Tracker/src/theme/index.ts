export const colors = {
  // Stitch Driver UI + Student App unified palette
  sunriseStart: "#FF5A1F",
  sunriseMid: "#FF8A00",
  sunriseEnd: "#FFC21A",
  deepOrange: "#FF5A1F",
  brightOrange: "#FF8A00",
  goldenYellow: "#FFC21A",
  electricBlue: "#2B2FD0",
  deepNavy: "#1B1450",

  liveBlue: "#2B2FD0",
  onLiveBlue: "#FFFFFF",
  liveBlueContainer: "#E0E0FF",
  onLiveBlueContainer: "#02006D",

  success: "#14B85A",
  onSuccess: "#00210C",
  successContainer: "#DCFCE7",
  onSuccessContainer: "#0B532A",

  warning: "#F59E0B",
  onWarning: "#1B1450",
  warningContainer: "#FEF3C7",
  onWarningContainer: "#451A03",

  error: "#E5384F",
  onError: "#FFFFFF",
  errorContainer: "#FFEDEA",
  onErrorContainer: "#690005",

  surfaceVariant: "#FFF5EE",
  surfaceContainer: "#FFF8F3",
  surfaceContainerHigh: "#FFEDE8",
  outline: "#7570AF",
  outlineVariant: "#E4DFFF",

  // Backward-compatible keys for existing screens
  brand: "#FF5A1F",
  brandPressed: "#D84100",
  onBrand: "#FFFFFF",
  accent: "#FFC21A",
  background: "#FFF8F3",
  surface: "#FFFFFF",
  surfacePressed: "#FFF5EE",
  activeRow: "#FFEDE8",
  textPrimary: "#1B1450",
  textSecondary: "#443F7B",
  textMuted: "#7570AF",
  border: "#E4DFFF",
  inputBorder: "#E4DFFF",
  errorBg: "#FFEDEA",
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
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  pageMargin: 24,
} as const;

export const radius = {
  sm: 12,
  md: 20,
  lg: 28,
  xl: 32,
  sheet: 32,
  full: 9999,
} as const;

export const shadows = {
  sunrise: {
    shadowColor: "#FF5A1F",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 8,
  },
  soft: {
    shadowColor: "#1B1450",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  sheet: {
    shadowColor: "#1B1450",
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
} as const;

export const typography = {
  // Backward-compatible scale (sunlight-readable)
  title: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700" as const,
  },
  subtitle: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600" as const,
  },
  body: {
    fontFamily: fonts.bodyEn,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "500" as const,
  },
  label: {
    fontFamily: fonts.bodyEn,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600" as const,
  },
  caption: {
    fontFamily: fonts.bodyEn,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "500" as const,
  },
  button: {
    fontFamily: fonts.bodyEn,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "700" as const,
  },
  // Stitch tokens
  displayLg: {
    fontFamily: fonts.headingExtraBold,
    fontSize: 34,
    lineHeight: 40,
  },
  headlineMd: {
    fontFamily: fonts.headingBold,
    fontSize: 24,
    lineHeight: 32,
  },
  titleLg: {
    fontFamily: fonts.headingBold,
    fontSize: 22,
    lineHeight: 28,
  },
  bodyLg: {
    fontFamily: fonts.bodyEn,
    fontSize: 20,
    lineHeight: 28,
  },
  bodyMd: {
    fontFamily: fonts.bodyEn,
    fontSize: 18,
    lineHeight: 26,
  },
} as const;

export const buttonMetrics = {
  height: 64,
  googleHeight: 64,
  inputHeight: 58,
  radius: 28,
} as const;
