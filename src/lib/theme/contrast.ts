import type { ContrastCheckResult, ThemePalette } from "./types";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value.trim());
}

export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (HEX_COLOR_RE.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHexColor(hex, "#000000").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function linearizeChannel(channel: number): number {
  const s = channel / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 relative luminance (0 = black, 1 = white).
 */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

/**
 * WCAG 2.1 contrast ratio between two hex colors (1.0 to 21.0).
 */
export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function evaluateContrast(
  foreground: string,
  background: string
): ContrastCheckResult {
  const ratio = contrastRatio(foreground, background);
  const passesAAA = ratio >= 7;
  const passesAA = ratio >= 4.5;
  const passesAALarge = ratio >= 3;

  let label: ContrastCheckResult["label"] = "Fail";
  if (passesAAA) label = "AAA";
  else if (passesAA) label = "AA";
  else if (passesAALarge) label = "AA Large";

  return { ratio, passesAA, passesAALarge, passesAAA, label };
}

/**
 * Automatically chooses high-contrast ink (#FFFFFF or #0F172A) for any admin-picked brand fill.
 */
export function resolveContrastingForeground(backgroundHex: string): string {
  const whiteRatio = contrastRatio("#FFFFFF", backgroundHex);
  const inkRatio = contrastRatio("#0F172A", backgroundHex);
  return whiteRatio >= inkRatio ? "#FFFFFF" : "#0F172A";
}

export interface PaletteAuditItem {
  id: string;
  label: string;
  foreground: string;
  background: string;
  result: ContrastCheckResult;
  minTarget: "AA" | "AA Large";
}

/**
 * Audits critical readability pairs for a light or dark theme palette.
 */
export function auditThemePalette(palette: ThemePalette): PaletteAuditItem[] {
  const primaryFg = resolveContrastingForeground(palette.primary);
  const secondaryFg = resolveContrastingForeground(palette.secondary);
  const accentFg = resolveContrastingForeground(palette.accent);

  return [
    {
      id: "body-on-canvas",
      label: "Body text on page background",
      foreground: palette.textPrimary,
      background: palette.canvas,
      result: evaluateContrast(palette.textPrimary, palette.canvas),
      minTarget: "AA",
    },
    {
      id: "body-on-surface",
      label: "Body text on product cards",
      foreground: palette.textPrimary,
      background: palette.surface,
      result: evaluateContrast(palette.textPrimary, palette.surface),
      minTarget: "AA",
    },
    {
      id: "secondary-on-surface",
      label: "Specs & metadata on cards",
      foreground: palette.textSecondary,
      background: palette.surface,
      result: evaluateContrast(palette.textSecondary, palette.surface),
      minTarget: "AA",
    },
    {
      id: "primary-button",
      label: "Primary button label",
      foreground: primaryFg,
      background: palette.primary,
      result: evaluateContrast(primaryFg, palette.primary),
      minTarget: "AA",
    },
    {
      id: "secondary-button",
      label: "Secondary button label",
      foreground: secondaryFg,
      background: palette.secondary,
      result: evaluateContrast(secondaryFg, palette.secondary),
      minTarget: "AA",
    },
    {
      id: "accent-cta",
      label: "Accent CTA / highlight label",
      foreground: accentFg,
      background: palette.accent,
      result: evaluateContrast(accentFg, palette.accent),
      minTarget: "AA",
    },
    {
      id: "primary-on-surface",
      label: "Primary brand links on cards",
      foreground: palette.primary,
      background: palette.surface,
      result: evaluateContrast(palette.primary, palette.surface),
      minTarget: "AA Large",
    },
  ];
}
