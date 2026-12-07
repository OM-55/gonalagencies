import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  DEFAULT_STORE_BRAND_CONFIG,
  type BrandShowcaseItem,
  type CategoryNavItem,
  type StoreBrandConfig,
} from "@/lib/config/store";
import {
  getPublicBrands,
  getPublicCategories,
  getPublishedProducts,
  type PublishedProductListItem,
} from "@/lib/catalog/server";
import {
  createDefaultHomepageSections,
  normalizeHomepageSectionRow,
  type HomepageSectionRecord,
  type RawHomepageSectionRow,
} from "./types";

export const HOMEPAGE_CACHE_TAG = "homepage-sections";

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const fetchPublishedHomepageSectionsCached = unstable_cache(
  async (): Promise<HomepageSectionRecord[]> => {
    const client = createPublicReadClient();
    if (!client) return createDefaultHomepageSections();

    try {
      const { data, error } = await client
        .from("homepage_sections")
        .select("id, section_key, title, sort_order, is_visible, config, updated_at")
        .order("sort_order", { ascending: true })
        .order("updated_at", { ascending: true });

      if (error || !data || data.length === 0) {
        return createDefaultHomepageSections();
      }

      return (data as RawHomepageSectionRow[]).map(normalizeHomepageSectionRow);
    } catch {
      return createDefaultHomepageSections();
    }
  },
  ["gonal-published-homepage-sections"],
  { tags: [HOMEPAGE_CACHE_TAG], revalidate: 300 }
);

/**
 * Public cached reader for the storefront homepage.
 * Invalidated immediately when Owner/Manager publishes changes in Admin Homepage Builder.
 */
export async function getPublishedHomepageSections(): Promise<
  HomepageSectionRecord[]
> {
  if (!isSupabaseConfigured()) {
    return createDefaultHomepageSections();
  }
  const all = await fetchPublishedHomepageSectionsCached();
  return all.filter((s) => s.isVisible);
}

export interface AdminStoreBrandingData extends StoreBrandConfig {
  contactEmail: string | null;
}

export interface AdminHomepageBuilderData {
  sections: HomepageSectionRecord[];
  branding: AdminStoreBrandingData;
  products: PublishedProductListItem[];
  categories: CategoryNavItem[];
  brands: BrandShowcaseItem[];
}

/**
 * Authenticated Admin loader for `/admin/homepage` (uncached, reads latest DB state).
 */
export async function getAdminHomepageBuilderData(): Promise<AdminHomepageBuilderData> {
  const defaultBranding: AdminStoreBrandingData = {
    ...DEFAULT_STORE_BRAND_CONFIG,
    contactEmail: null,
  };

  if (!isSupabaseConfigured()) {
    return {
      sections: createDefaultHomepageSections(),
      branding: defaultBranding,
      products: [],
      categories: [],
      brands: [],
    };
  }

  const supabase = await createSupabaseServerClient();

  const [
    { data: sectionRows },
    { data: settingsRow },
    products,
    categories,
    brands,
  ] = await Promise.all([
    supabase
      .from("homepage_sections")
      .select("id, section_key, title, sort_order, is_visible, config, updated_at")
      .order("sort_order", { ascending: true })
      .order("updated_at", { ascending: true }),
    supabase
      .from("store_settings")
      .select(
        "store_name, store_description, logo_light_url, logo_dark_url, favicon_url, contact_phone, whatsapp_number, contact_email, showroom_address, opening_hours"
      )
      .eq("id", 1)
      .maybeSingle(),
    getPublishedProducts(),
    getPublicCategories(),
    getPublicBrands(),
  ]);

  const sections =
    sectionRows && sectionRows.length > 0
      ? (sectionRows as RawHomepageSectionRow[]).map(normalizeHomepageSectionRow)
      : createDefaultHomepageSections();

  const branding: AdminStoreBrandingData = settingsRow
    ? {
        storeName: settingsRow.store_name || DEFAULT_STORE_BRAND_CONFIG.storeName,
        storeDescription:
          settingsRow.store_description ??
          DEFAULT_STORE_BRAND_CONFIG.storeDescription,
        logoLightUrl: settingsRow.logo_light_url ?? null,
        logoDarkUrl: settingsRow.logo_dark_url ?? null,
        faviconUrl: settingsRow.favicon_url ?? null,
        contactPhone: settingsRow.contact_phone ?? null,
        contactWhatsApp: settingsRow.whatsapp_number ?? null,
        contactEmail: settingsRow.contact_email ?? null,
        storeAddress: settingsRow.showroom_address ?? null,
        storeHours: settingsRow.opening_hours ?? null,
      }
    : defaultBranding;

  return {
    sections,
    branding,
    products,
    categories,
    brands,
  };
}
