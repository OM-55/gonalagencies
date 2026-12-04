import "server-only";

import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import {
  DEFAULT_CATEGORY_TAXONOMY,
  type BrandShowcaseItem,
  type CategoryNavItem,
  type ProductCardData,
} from "@/lib/config/store";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const CATALOG_CACHE_TAGS = {
  categories: "catalog-categories",
  brands: "catalog-brands",
  products: "catalog-products",
} as const;

function createPublicCatalogClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;

  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function toIconKey(raw: string | null | undefined): CategoryNavItem["iconKey"] {
  switch (raw) {
    case "refrigerator":
    case "washing-machine":
    case "air-conditioner":
    case "television":
    case "ceiling-fan":
    case "table-fan":
    case "air-cooler":
      return raw;
    default:
      return "appliance";
  }
}

interface RawCategoryRow {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  image_url: string | null;
  icon_key: string | null;
  is_active: boolean;
  sort_order: number;
  subcategories:
    | {
        id: string;
        name: string;
        slug: string;
        is_active: boolean;
        sort_order: number;
      }[]
    | null;
}

const fetchPublicCategoriesCached = unstable_cache(
  async (): Promise<CategoryNavItem[]> => {
    const client = createPublicCatalogClient();
    if (!client) return [...DEFAULT_CATEGORY_TAXONOMY];

    try {
      const { data, error } = await client
        .from("categories")
        .select(
          "id, name, slug, tagline, image_url, icon_key, is_active, sort_order, subcategories(id, name, slug, is_active, sort_order)"
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error || !data) {
        return [...DEFAULT_CATEGORY_TAXONOMY];
      }

      // If Supabase is connected and categories have been created, use them exclusively.
      // Before the store owner adds their first DB category, show the clean initial taxonomy structure.
      if (data.length === 0) {
        return [...DEFAULT_CATEGORY_TAXONOMY];
      }

      return (data as RawCategoryRow[]).map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        tagline: cat.tagline,
        imageUrl: cat.image_url,
        iconKey: toIconKey(cat.icon_key),
        isActive: cat.is_active,
        subcategories: (cat.subcategories ?? [])
          .filter((sub) => sub.is_active)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((sub) => ({
            id: sub.id,
            name: sub.name,
            slug: sub.slug,
            isActive: sub.is_active,
          })),
      }));
    } catch {
      return [...DEFAULT_CATEGORY_TAXONOMY];
    }
  },
  ["gonal-public-categories"],
  { tags: [CATALOG_CACHE_TAGS.categories], revalidate: 120 }
);

export async function getPublicCategories(): Promise<CategoryNavItem[]> {
  if (!isSupabaseConfigured()) {
    return [...DEFAULT_CATEGORY_TAXONOMY];
  }
  return fetchPublicCategoriesCached();
}

const fetchPublicBrandsCached = unstable_cache(
  async (): Promise<BrandShowcaseItem[]> => {
    const client = createPublicCatalogClient();
    if (!client) return [];

    try {
      const { data, error } = await client
        .from("brands")
        .select("id, name, slug, logo_url, monogram, category_focus, is_active, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error || !data) return [];

      return data.map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        logoUrl: b.logo_url ?? null,
        monogram: b.monogram || b.name.slice(0, 2).toUpperCase(),
        categoryFocus: b.category_focus ?? "Home Appliances",
        isActive: b.is_active,
      }));
    } catch {
      return [];
    }
  },
  ["gonal-public-brands"],
  { tags: [CATALOG_CACHE_TAGS.brands], revalidate: 120 }
);

export async function getPublicBrands(): Promise<BrandShowcaseItem[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchPublicBrandsCached();
}

interface RawProductRow {
  id: string;
  slug: string;
  name: string;
  brand_name_snapshot: string;
  model_number: string | null;
  sku: string;
  selling_price: number | string;
  mrp: number | string;
  short_description: string | null;
  delivery_info: string | null;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new_arrival: boolean;
  is_clearance: boolean;
  categories: { name: string; slug: string } | { name: string; slug: string }[] | null;
  brands: { name: string } | { name: string }[] | null;
  product_images: { url: string; is_primary: boolean; sort_order: number }[] | null;
  product_specifications:
    | { spec_key: string; spec_value: string; is_highlight: boolean; sort_order: number }[]
    | null;
  inventory: { stock_qty: number; allow_backorder: boolean } | { stock_qty: number; allow_backorder: boolean }[] | null;
}

function mapProductRowToCard(row: RawProductRow): ProductCardData {
  const catRel = Array.isArray(row.categories) ? row.categories[0] : row.categories;
  const brandRel = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  const invRel = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;

  const sortedImages = [...(row.product_images ?? [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return a.sort_order - b.sort_order;
  });

  const sortedSpecs = [...(row.product_specifications ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );
  const highlightSpecs = sortedSpecs
    .filter((s) => s.is_highlight)
    .map((s) => `${s.spec_key}: ${s.spec_value}`);
  const keySpecs =
    highlightSpecs.length > 0
      ? highlightSpecs.slice(0, 3)
      : sortedSpecs.slice(0, 2).map((s) => `${s.spec_key}: ${s.spec_value}`);

  const badges: string[] = [];
  if (row.is_bestseller) badges.push("Bestseller");
  else if (row.is_new_arrival) badges.push("New Arrival");
  else if (row.is_clearance) badges.push("Clearance");
  else if (row.is_featured) badges.push("Featured");

  const stockQty = invRel?.stock_qty ?? 0;
  const inStock = stockQty > 0 || Boolean(invRel?.allow_backorder);

  return {
    id: row.id,
    slug: row.slug,
    brandName: brandRel?.name || row.brand_name_snapshot || "Appliance",
    title: row.name,
    categoryName: catRel?.name ?? "Appliances",
    categorySlug: catRel?.slug ?? "appliances",
    imageUrl: sortedImages[0]?.url ?? null,
    keySpecs,
    highlights: row.short_description ? [row.short_description] : undefined,
    offerPrice: Number(row.selling_price),
    mrp: Number(row.mrp),
    inStock,
    availabilityLabel: inStock ? "In Stock" : "Out of Stock",
    badges,
    deliverySummary: row.delivery_info ?? null,
    isDemoFixture: false,
  };
}

export interface PublishedProductListItem extends ProductCardData {
  isFeatured: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isClearance: boolean;
  modelNumber: string | null;
  sku: string;
  stockQty: number;
}

const fetchPublishedProductsCached = unstable_cache(
  async (): Promise<PublishedProductListItem[]> => {
    const client = createPublicCatalogClient();
    if (!client) return [];

    try {
      const { data, error } = await client
        .from("products")
        .select(
          `id, slug, name, brand_name_snapshot, model_number, sku, selling_price, mrp,
           short_description, delivery_info, is_featured, is_bestseller, is_new_arrival, is_clearance,
           categories(name, slug),
           brands(name),
           product_images(url, is_primary, sort_order),
           product_specifications(spec_key, spec_value, is_highlight, sort_order),
           inventory(stock_qty, allow_backorder)`
        )
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error || !data) return [];

      return (data as RawProductRow[]).map((row) => {
        const invRel = Array.isArray(row.inventory) ? row.inventory[0] : row.inventory;
        return {
          ...mapProductRowToCard(row),
          isFeatured: row.is_featured,
          isBestseller: row.is_bestseller,
          isNewArrival: row.is_new_arrival,
          isClearance: row.is_clearance,
          modelNumber: row.model_number,
          sku: row.sku,
          stockQty: invRel?.stock_qty ?? 0,
        };
      });
    } catch {
      return [];
    }
  },
  ["gonal-published-products"],
  { tags: [CATALOG_CACHE_TAGS.products], revalidate: 60 }
);

export async function getPublishedProducts(): Promise<PublishedProductListItem[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchPublishedProductsCached();
}

export async function searchPublishedProducts(
  query: string
): Promise<PublishedProductListItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return getPublishedProducts();

  const all = await getPublishedProducts();
  const needle = trimmed.toLowerCase();

  return all.filter(
    (p) =>
      p.title.toLowerCase().includes(needle) ||
      p.brandName.toLowerCase().includes(needle) ||
      p.categoryName.toLowerCase().includes(needle) ||
      (p.modelNumber?.toLowerCase().includes(needle) ?? false) ||
      p.sku.toLowerCase().includes(needle)
  );
}

/**
 * Admin dashboard summary metrics (authenticated server call).
 */
export async function getAdminCatalogMetrics() {
  if (!isSupabaseConfigured()) {
    return {
      categoriesCount: 0,
      subcategoriesCount: 0,
      brandsCount: 0,
      publishedProductsCount: 0,
      draftProductsCount: 0,
      lowStockCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  const [
    { count: categoriesCount },
    { count: subcategoriesCount },
    { count: brandsCount },
    { count: publishedProductsCount },
    { count: draftProductsCount },
    { data: lowStockRows },
  ] = await Promise.all([
    supabase.from("categories").select("*", { count: "exact", head: true }),
    supabase.from("subcategories").select("*", { count: "exact", head: true }),
    supabase.from("brands").select("*", { count: "exact", head: true }),
    supabase
      .from("products")
      .select("*", { count: "exact", head: true })
      .eq("status", "published"),
    supabase
      .from("products")
      .select("*", { count: "exact", head: true })
      .eq("status", "draft"),
    supabase
      .from("inventory")
      .select("stock_qty, low_stock_threshold"),
  ]);

  const lowStockCount = (lowStockRows ?? []).filter(
    (r) => r.stock_qty <= r.low_stock_threshold
  ).length;

  return {
    categoriesCount: categoriesCount ?? 0,
    subcategoriesCount: subcategoriesCount ?? 0,
    brandsCount: brandsCount ?? 0,
    publishedProductsCount: publishedProductsCount ?? 0,
    draftProductsCount: draftProductsCount ?? 0,
    lowStockCount,
  };
}
