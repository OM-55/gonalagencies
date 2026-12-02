export type ColorMode = "light" | "dark" | "system";
export type ResolvedColorMode = "light" | "dark";

/**
 * Independent colour token palette for a single mode (light or dark).
 * All values are normalized 6-digit hex strings (#RRGGBB).
 */
export interface ThemePalette {
  /** Primary brand anchor (trust, headers, primary links/buttons) */
  primary: string;
  /** Secondary structural brand tone */
  secondary: string;
  /** Energetic CTA & promotional highlight */
  accent: string;
  /** Page canvas background */
  canvas: string;
  /** Elevated card / panel surface */
  surface: string;
  /** Muted container / pill / table header surface */
  subtle: string;
  /** Neutral stage behind product imagery (keeps white-bg appliance photos clean) */
  productStage: string;
  /** Primary high-contrast reading ink */
  textPrimary: string;
  /** Secondary specs & helper copy ink */
  textSecondary: string;
  /** Subtle border & card outline */
  borderSubtle: string;
}

export interface ThemeRadiusScale {
  sm: string;
  md: string;
  lg: string;
}

export interface ThemeTokens {
  light: ThemePalette;
  dark: ThemePalette;
  radius: ThemeRadiusScale;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  tokens: ThemeTokens;
}

export interface StoreThemeConfig {
  activePresetId: string | null;
  draft: ThemeTokens;
  published: ThemeTokens;
  version: number;
  updatedAt: string;
  publishedAt: string | null;
}

export interface ContrastCheckResult {
  ratio: number;
  passesAA: boolean;
  passesAALarge: boolean;
  passesAAA: boolean;
  label: "AAA" | "AA" | "AA Large" | "Fail";
}
