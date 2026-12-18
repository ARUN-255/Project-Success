export const colors = {
  deepOrange: "#FF5A1F",
  brightOrange: "#FF8A00",
  goldenYellow: "#FFC21A",
  electricBlue: "#2B2FD0",
  deepNavy: "#1B1450",
  white: "#FFFFFF",
  softGrey: "#F3F1FB",
  borderLight: "#E8E6F2",
  borderRadio: "#D3CDE6",
  textPrimary: "#1B1450",
  textSecondary: "#6B6790",
  error: "#E5384F",
  errorBg: "#FFF1F2",
  errorBorder: "#FECDD3",
} as const;

export const gradients = {
  sunrise: "linear-gradient(135deg, #FF5A1F 0%, #FF8A00 55%, #FFC21A 100%)",
  button: "linear-gradient(135deg, #FF5A1F 0%, #FF8A00 100%)",
} as const;

export const fontFamilies = {
  heading: ['"Baloo Thambi 2"', "system-ui", "sans-serif"],
  body: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
  tamil: ['"Hind Madurai"', "system-ui", "sans-serif"],
};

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
