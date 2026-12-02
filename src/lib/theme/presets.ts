import type { ThemePreset, ThemeTokens } from "./types";

const DEFAULT_RADIUS = {
  sm: "6px",
  md: "10px",
  lg: "16px",
} as const;

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: "gonal-indigo-copper",
    name: "Gonal Indigo & Copper",
    description:
      "Default showroom identity: trustworthy deep indigo paired with energetic warm copper CTAs.",
    tokens: {
      light: {
        primary: "#1E3A8A",
        secondary: "#334155",
        accent: "#C2410C",
        canvas: "#F8F9FB",
        surface: "#FFFFFF",
        subtle: "#F1F4F8",
        productStage: "#F2F4F7",
        textPrimary: "#111827",
        textSecondary: "#4B5563",
        borderSubtle: "#E2E8F0",
      },
      dark: {
        primary: "#60A5FA",
        secondary: "#94A3B8",
        accent: "#FB923C",
        canvas: "#0E131A",
        surface: "#161E29",
        subtle: "#1E293B",
        productStage: "#E8ECF2",
        textPrimary: "#F1F5F9",
        textSecondary: "#CBD5E1",
        borderSubtle: "#273449",
      },
      radius: { ...DEFAULT_RADIUS },
    },
  },
  {
    id: "showroom-emerald-slate",
    name: "Showroom Emerald & Slate",
    description:
      "Fresh home-appliance aesthetic with calm emerald authority and warm amber highlights.",
    tokens: {
      light: {
        primary: "#065F46",
        secondary: "#334155",
        accent: "#B45309",
        canvas: "#F7FAF8",
        surface: "#FFFFFF",
        subtle: "#ECF3EF",
        productStage: "#F1F5F3",
        textPrimary: "#0F172A",
        textSecondary: "#475569",
        borderSubtle: "#DCE6E0",
      },
      dark: {
        primary: "#34D399",
        secondary: "#94A3B8",
        accent: "#FBBF24",
        canvas: "#0C1513",
        surface: "#13211E",
        subtle: "#1B2E2A",
        productStage: "#E6EFEA",
        textPrimary: "#F1F5F9",
        textSecondary: "#CBD5E1",
        borderSubtle: "#243B35",
      },
      radius: { ...DEFAULT_RADIUS },
    },
  },
  {
    id: "royal-cobalt-saffron",
    name: "Royal Cobalt & Saffron",
    description:
      "High-clarity Indian retail palette with vivid cobalt structure and saffron action accents.",
    tokens: {
      light: {
        primary: "#1D4ED8",
        secondary: "#1E293B",
        accent: "#C2410C",
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        subtle: "#EFF4FA",
        productStage: "#F1F5F9",
        textPrimary: "#0F172A",
        textSecondary: "#475569",
        borderSubtle: "#DBE3EE",
      },
      dark: {
        primary: "#60A5FA",
        secondary: "#CBD5E1",
        accent: "#FDBA74",
        canvas: "#0B1120",
        surface: "#141D31",
        subtle: "#1E2A44",
        productStage: "#E9EFF6",
        textPrimary: "#F8FAFC",
        textSecondary: "#CBD5E1",
        borderSubtle: "#263554",
      },
      radius: { ...DEFAULT_RADIUS },
    },
  },
  {
    id: "terracotta-espresso",
    name: "Warm Terracotta & Espresso",
    description:
      "Distinctive warm architectural showroom look with grounded espresso typography.",
    tokens: {
      light: {
        primary: "#9A3412",
        secondary: "#44403C",
        accent: "#0F766E",
        canvas: "#FAF8F6",
        surface: "#FFFFFF",
        subtle: "#F3EFEA",
        productStage: "#F4F1ED",
        textPrimary: "#1C1917",
        textSecondary: "#57534E",
        borderSubtle: "#E7E2DC",
      },
      dark: {
        primary: "#FB923C",
        secondary: "#A8A29E",
        accent: "#2DD4BF",
        canvas: "#14110F",
        surface: "#1E1A17",
        subtle: "#2A2420",
        productStage: "#ECE8E3",
        textPrimary: "#FAF8F5",
        textSecondary: "#D6D3D1",
        borderSubtle: "#362F2A",
      },
      radius: { ...DEFAULT_RADIUS },
    },
  },
  {
    id: "graphite-teal",
    name: "Minimal Graphite & Teal",
    description:
      "Restrained modern appliance showroom combining deep graphite with crisp ocean teal.",
    tokens: {
      light: {
        primary: "#0F766E",
        secondary: "#1F2937",
        accent: "#1D4ED8",
        canvas: "#F7F8FA",
        surface: "#FFFFFF",
        subtle: "#EEF1F5",
        productStage: "#F1F3F6",
        textPrimary: "#111827",
        textSecondary: "#4B5563",
        borderSubtle: "#DFE4EC",
      },
      dark: {
        primary: "#2DD4BF",
        secondary: "#D1D5DB",
        accent: "#60A5FA",
        canvas: "#0D1116",
        surface: "#151B23",
        subtle: "#1E2631",
        productStage: "#E8ECF1",
        textPrimary: "#F3F4F6",
        textSecondary: "#CBD5E1",
        borderSubtle: "#2A3441",
      },
      radius: { ...DEFAULT_RADIUS },
    },
  },
];

export const DEFAULT_THEME_PRESET_ID = THEME_PRESETS[0].id;

export function getDefaultThemeTokens(): ThemeTokens {
  return structuredClone(THEME_PRESETS[0].tokens);
}

export function findThemePreset(id: string | null): ThemePreset | undefined {
  if (!id) return undefined;
  return THEME_PRESETS.find((preset) => preset.id === id);
}
