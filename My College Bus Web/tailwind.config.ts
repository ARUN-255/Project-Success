import type { Config } from "tailwindcss";
import { colors, fontFamilies, radii, spacing } from "./src/theme/tokens";

const config: Config = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        "deep-orange": colors.deepOrange,
        "bright-orange": colors.brightOrange,
        "golden-yellow": colors.goldenYellow,
        "electric-blue": colors.electricBlue,
        "deep-navy": colors.deepNavy,
        "soft-grey": colors.softGrey,
        "border-light": colors.borderLight,
        "border-radio": colors.borderRadio,
        "text-primary": colors.textPrimary,
        "text-secondary": colors.textSecondary,
        error: colors.error,
        "error-bg": colors.errorBg,
        "error-border": colors.errorBorder,
      },
      fontFamily: {
        heading: fontFamilies.heading,
        body: fontFamilies.body,
        tamil: fontFamilies.tamil,
      },
      borderRadius: {
        badge: `${radii.badge}px`,
        card: `${radii.card}px`,
        button: `${radii.button}px`,
        sheet: `${radii.sheet}px`,
      },
      spacing: {
        "page-margin": `${spacing.pageMargin}px`,
      },
    },
  },
  plugins: [],
};

export default config;
