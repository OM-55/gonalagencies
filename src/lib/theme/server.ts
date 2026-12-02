import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { sanitizeThemeTokens } from "./css-vars";
import {
  DEFAULT_THEME_PRESET_ID,
  getDefaultThemeTokens,
} from "./presets";
import { createInitialThemeConfig } from "./store";
import type { StoreThemeConfig, ThemeTokens } from "./types";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DEFAULT_STORE_BRAND_CONFIG,
  type StoreBrandConfig,
} from "@/lib/config/store";

export const STORE_THEME_CACHE_TAG = "store-theme";
export const STORE_BRANDING_CACHE_TAG = "store-branding";

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

const fetchPublishedThemeCached = unstable_cache(
  async (): Promise<ThemeTokens> => {
    const client = createPublicReadClient();
    if (!client) {
      return getDefaultThemeTokens();
    }

    try {
      const { data, error } = await client
        .from("store_settings")
        .select("theme_published")
        .eq("id", 1)
        .maybeSingle();

      if (error || !data?.theme_published) {
        return getDefaultThemeTokens();
      }

      return sanitizeThemeTokens(
        data.theme_published as Partial<ThemeTokens>
      );
    } catch {
      return getDefaultThemeTokens();
    }
  },
  ["gonal-published-theme"],
  {
    tags: [STORE_THEME_CACHE_TAG],
    revalidate: 300,
  }
);

/**
 * Server-side zero-FOUC theme loader for RootLayout.
 * Reads cached published tokens from PostgreSQL `store_settings`,
 * invalidated immediately when an admin publishes in Theme Studio.
 */
export async function getPublishedThemeTokens(): Promise<ThemeTokens> {
  if (!isSupabaseConfigured()) {
    return getDefaultThemeTokens();
  }
  return fetchPublishedThemeCached();
}

const fetchStoreBrandCached = unstable_cache(
  async (): Promise<StoreBrandConfig> => {
    const client = createPublicReadClient();
    if (!client) {
      return DEFAULT_STORE_BRAND_CONFIG;
    }

    try {
      const { data, error } = await client
        .from("store_settings")
        .select(
          "store_name, store_description, logo_light_url, logo_dark_url, favicon_url, contact_phone, whatsapp_number, showroom_address, opening_hours"
        )
        .eq("id", 1)
        .maybeSingle();

      if (error || !data) {
        return DEFAULT_STORE_BRAND_CONFIG;
      }

      return {
        storeName: data.store_name || DEFAULT_STORE_BRAND_CONFIG.storeName,
        storeDescription:
          data.store_description ?? DEFAULT_STORE_BRAND_CONFIG.storeDescription,
        logoLightUrl: data.logo_light_url ?? null,
        logoDarkUrl: data.logo_dark_url ?? null,
        faviconUrl: data.favicon_url ?? null,
        contactPhone: data.contact_phone ?? null,
        contactWhatsApp: data.whatsapp_number ?? null,
        storeAddress: data.showroom_address ?? null,
        storeHours: data.opening_hours ?? null,
      };
    } catch {
      return DEFAULT_STORE_BRAND_CONFIG;
    }
  },
  ["gonal-store-branding"],
  {
    tags: [STORE_BRANDING_CACHE_TAG],
    revalidate: 300,
  }
);

export async function getPublishedStoreBrandConfig(): Promise<StoreBrandConfig> {
  if (!isSupabaseConfigured()) {
    return DEFAULT_STORE_BRAND_CONFIG;
  }
  return fetchStoreBrandCached();
}

/**
 * Authenticated admin loader for Theme Studio (uncached, reads latest draft + published).
 */
export async function getAdminThemeConfig(): Promise<StoreThemeConfig> {
  if (!isSupabaseConfigured()) {
    return createInitialThemeConfig();
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("store_settings")
    .select(
      "theme_active_preset_id, theme_draft, theme_published, theme_version, theme_published_at, updated_at"
    )
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) {
    return createInitialThemeConfig();
  }

  const published = sanitizeThemeTokens(
    (data.theme_published as Partial<ThemeTokens> | null) ?? undefined
  );
  const draft = sanitizeThemeTokens(
    (data.theme_draft as Partial<ThemeTokens> | null) ?? published
  );

  return {
    activePresetId:
      data.theme_active_preset_id ?? DEFAULT_THEME_PRESET_ID,
    draft,
    published,
    version: data.theme_version ?? 1,
    updatedAt: data.updated_at ?? new Date().toISOString(),
    publishedAt: data.theme_published_at ?? null,
  };
}
