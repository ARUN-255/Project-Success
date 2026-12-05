export const colors = {
  brand: "#1D4ED8",
  brandPressed: "#1E40AF",
  onBrand: "#FFFFFF",
  accent: "#F59E0B",
  background: "#F8FAFC",
  surface: "#FFFFFF",
  surfacePressed: "#F1F5F9",
  activeRow: "#EFF6FF",
  textPrimary: "#0F172A",
  textSecondary: "#475569",
  textMuted: "#64748B",
  border: "#E2E8F0",
  inputBorder: "#CBD5E1",
  success: "#16A34A",
  warning: "#D97706",
  error: "#DC2626",
  errorBg: "#FEE2E2",
} as const;

export const spacing = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 28,
} as const;

export const radius = {
  sm: 14,
  md: 16,
  lg: 24,
  sheet: 32,
} as const;

export const typography = {
  title: {
    fontSize: 24,
    fontWeight: "700" as const,
  },
  subtitle: {
    fontSize: 19,
    fontWeight: "600" as const,
  },
  body: {
    fontSize: 17,
    fontWeight: "400" as const,
  },
  label: {
    fontSize: 15,
    fontWeight: "600" as const,
  },
  caption: {
    fontSize: 14,
    fontWeight: "400" as const,
  },
  button: {
    fontSize: 20,
    fontWeight: "700" as const,
  },
} as const;

export const buttonMetrics = {
  height: 64,
  googleHeight: 60,
  inputHeight: 56,
  radius: 16,
} as const;