import {
  normalizeHexColor,
  resolveContrastingForeground,
} from "./contrast";
import { getDefaultThemeTokens } from "./presets";
import type { ThemePalette, ThemeTokens } from "./types";

const SAFE_RADIUS_RE = /^\d{1,2}px$/;

function sanitizeRadius(value: string, fallback: string): string {
  return SAFE_RADIUS_RE.test(value.trim()) ? value.trim() : fallback;
}

export function sanitizeThemePalette(
  palette: Partial<ThemePalette> | undefined,
  fallback: ThemePalette
): ThemePalette {
  return {
    primary: normalizeHexColor(palette?.primary ?? "", fallback.primary),
    secondary: normalizeHexColor(palette?.secondary ?? "", fallback.secondary),
    accent: normalizeHexColor(palette?.accent ?? "", fallback.accent),
    canvas: normalizeHexColor(palette?.canvas ?? "", fallback.canvas),
    surface: normalizeHexColor(palette?.surface ?? "", fallback.surface),
    subtle: normalizeHexColor(palette?.subtle ?? "", fallback.subtle),
    productStage: normalizeHexColor(
      palette?.productStage ?? "",
      fallback.productStage
    ),
    textPrimary: normalizeHexColor(
      palette?.textPrimary ?? "",
      fallback.textPrimary
    ),
    textSecondary: normalizeHexColor(
      palette?.textSecondary ?? "",
      fallback.textSecondary
    ),
    borderSubtle: normalizeHexColor(
      palette?.borderSubtle ?? "",
      fallback.borderSubtle
    ),
  };
}

export function sanitizeThemeTokens(
  tokens: Partial<ThemeTokens> | undefined
): ThemeTokens {
  const defaults = getDefaultThemeTokens();
  return {
    light: sanitizeThemePalette(tokens?.light, defaults.light),
    dark: sanitizeThemePalette(tokens?.dark, defaults.dark),
    radius: {
      sm: sanitizeRadius(tokens?.radius?.sm ?? "", defaults.radius.sm),
      md: sanitizeRadius(tokens?.radius?.md ?? "", defaults.radius.md),
      lg: sanitizeRadius(tokens?.radius?.lg ?? "", defaults.radius.lg),
    },
  };
}

/**
 * Produces a flat dictionary of CSS custom properties for a single palette mode.
 * Used for inline scoped previews in Theme Studio.
 */
export function buildPaletteCssVariables(
  palette: ThemePalette,
  radius: ThemeTokens["radius"]
): Record<string, string> {
  return {
    "--brand-primary": palette.primary,
    "--brand-primary-fg": resolveContrastingForeground(palette.primary),
    "--brand-secondary": palette.secondary,
    "--brand-secondary-fg": resolveContrastingForeground(palette.secondary),
    "--brand-accent": palette.accent,
    "--brand-accent-fg": resolveContrastingForeground(palette.accent),
    "--bg-canvas": palette.canvas,
    "--bg-surface": palette.surface,
    "--bg-subtle": palette.subtle,
    "--product-stage-bg": palette.productStage,
    "--text-primary": palette.textPrimary,
    "--text-secondary": palette.textSecondary,
    "--border-subtle": palette.borderSubtle,
    "--ring-focus": palette.primary,
    "--radius-sm": radius.sm,
    "--radius-md": radius.md,
    "--radius-lg": radius.lg,
  };
}

function formatCssDeclarations(vars: Record<string, string>): string {
  return Object.entries(vars)
    .map(([key, value]) => `  ${key}: ${value};`)
    .join("\n");
}

/**
 * Generates sanitized CSS injected server-side in app/layout.tsx.
 * Scoped to `.storefront-theme` so Admin Dashboard chrome remains isolated
 * and legible regardless of custom storefront brand colours.
 */
export function serializeStorefrontThemeCss(rawTokens: ThemeTokens): string {
  const tokens = sanitizeThemeTokens(rawTokens);
  const lightVars = buildPaletteCssVariables(tokens.light, tokens.radius);
  const darkVars = buildPaletteCssVariables(tokens.dark, tokens.radius);

  return [
    `.storefront-theme {`,
    formatCssDeclarations(lightVars),
    `}`,
    `.dark .storefront-theme, .storefront-theme.dark {`,
    formatCssDeclarations(darkVars),
    `}`,
  ].join("\n");
}
