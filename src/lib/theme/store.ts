import {
  DEFAULT_THEME_PRESET_ID,
  getDefaultThemeTokens,
} from "./presets";
import { sanitizeThemeTokens } from "./css-vars";
import type { StoreThemeConfig, ThemeTokens } from "./types";

export const THEME_CONFIG_STORAGE_KEY = "gonal_theme_config_v1";
export const PUBLISHED_THEME_COOKIE = "gonal_published_theme_v1";
export const COLOR_MODE_COOKIE = "gonal_color_mode";

export function createInitialThemeConfig(): StoreThemeConfig {
  const defaults = getDefaultThemeTokens();
  const now = new Date().toISOString();
  return {
    activePresetId: DEFAULT_THEME_PRESET_ID,
    draft: structuredClone(defaults),
    published: structuredClone(defaults),
    version: 1,
    updatedAt: now,
    publishedAt: now,
  };
}

/**
 * Safely decodes published ThemeTokens stored in cookie (Phase 2 interim layer).
 * In Phase 3, this server loader reads from PostgreSQL via Next.js cached tags
 * (`revalidateTag("store-theme")`) with zero interface changes for consumers.
 */
export function parsePublishedThemeCookie(
  rawCookie: string | undefined
): ThemeTokens {
  if (!rawCookie) {
    return getDefaultThemeTokens();
  }
  try {
    const parsed = JSON.parse(decodeURIComponent(rawCookie)) as Partial<ThemeTokens>;
    return sanitizeThemeTokens(parsed);
  } catch {
    return getDefaultThemeTokens();
  }
}

export function encodePublishedThemeCookie(tokens: ThemeTokens): string {
  return encodeURIComponent(JSON.stringify(sanitizeThemeTokens(tokens)));
}
