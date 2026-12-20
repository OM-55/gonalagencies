import "server-only";

import { cache } from "react";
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
import { getStockStatus } from "@/lib/catalog/stock";
import { calculateDiscountPercent } from "@/lib/utils";

export const CATALOG_CACHE_TAGS = {
  categories: "catalog-categories",
  brands: "catalog-brands",
  products: "catalog-products",
} as const;

export type CatalogueSortOption =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "discount_desc";

export interface CatalogueFilterParams {
  q?: string;
  category?: string;
  sub?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sort?: CatalogueSortOption;
}

export interface ProductDetailImage {
  id: string;
  url: string;
  altText: string;
  isPrimary: boolean;
}

export interface ProductDetailSpec {
  id: string;
  specGroup: string;
  specKey: string;
  specValue: string;
  isHighlight: boolean;
}

export interface ProductDetailData {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  brandSlug: string | null;
  modelNumber: string | null;
  sku: string;
  categoryName: string;
  categorySlug: string;
  subcategoryName: string | null;
  subcategorySlug: string | null;
  sellingPrice: number;
  mrp: number;
  shortDescription: string | null;
  description: string | null;
  warrantySummary: string | null;
  deliveryInfo: string | null;
  installationInfo: string | null;
  inStock: boolean;
  stockQty: number;
  lowStockThreshold: number;
  allowBackorder: boolean;
  isFeatured: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isClearance: boolean;
  images: ProductDetailImage[];
  specifications: ProductDetailSpec[];
  seoTitle: string | null;
  seoDescription: string | null;
  ogImageUrl: string | null;
  createdAt: string;
}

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
  seo_title?: string | null;
  seo_description?: string | null;
  og_image_url?: string | null;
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
          "id, name, slug, tagline, image_url, seo_title, seo_description, og_image_url, icon_key, is_active, sort_order, subcategories(id, name, slug, is_active, sort_order)"
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error || !data || data.length === 0) {
        return [...DEFAULT_CATEGORY_TAXONOMY];
      }

      return (data as RawCategoryRow[]).map((cat) => ({
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        tagline: cat.tagline,
        imageUrl: cat.image_url,
        seoTitle: cat.seo_title ?? null,
        seoDescription: cat.seo_description ?? null,
        ogImageUrl: cat.og_image_url ?? null,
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
  { tags: [CATALOG_CACHE_TAGS.categories], revalidate: 300 }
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
        .select(
          "id, name, slug, logo_url, monogram, category_focus, is_active, sort_order"
        )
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
  { tags: [CATALOG_CACHE_TAGS.brands], revalidate: 300 }
);

export async function getPublicBrands(): Promise<BrandShowcaseItem[]> {
  if (!isSupabaseConfigured()) return [];
  return fetchPublicBrandsCached();
}

interface RawProductRow {
  id: string;
  slug: string;
  name: string;
  category_id?: string | null;
  subcategory_id?: string | null;
  brand_name_snapshot: string;
  model_number: string | null;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image_url?: string | null;
  sku: string;
  selling_price: number | string;
  mrp: number | string;
  short_description: string | null;
  description?: string | null;
  warranty_summary?: string | null;
  delivery_info: string | null;
  installation_info?: string | null;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new_arrival: boolean;
  is_clearance: boolean;
  created_at: string;
  categories:
    | { name: string; slug: string }
    | { name: string; slug: string }[]
    | null;
  subcategories?:
    | { name: string; slug: string }
    | { name: string; slug: string }[]
    | null;
  brands:
    | { name: string; slug?: string }
    | { name: string; slug?: string }[]
    | null;
  product_images:
    | {
        id?: string;
        url: string;
        alt_text?: string | null;
        is_primary: boolean;
        sort_order: number;
      }[]
    | null;
  product_specifications:
    | {
        id?: string;
        spec_group?: string;
        spec_key: string;
        spec_value: string;
        is_highlight: boolean;
        sort_order: number;
      }[]
    | null;
  inventory:
    | {
        stock_qty: number;
        low_stock_threshold?: number | null;
        allow_backorder: boolean;
      }
    | {
        stock_qty: number;
        low_stock_threshold?: number | null;
        allow_backorder: boolean;
      }[]
    | null;
}

export interface PublishedProductListItem extends ProductCardData {
  categoryId: string;
  subcategoryId: string | null;
  brandSlug: string | null;
  subcategorySlug: string | null;
  isFeatured: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isClearance: boolean;
  modelNumber: string | null;
  sku: string;
  stockQty: number;
  createdAt: string;
}

function mapProductRowToListItem(row: RawProductRow): PublishedProductListItem {
  const catRel = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  const subRel = Array.isArray(row.subcategories)
    ? row.subcategories[0]
    : row.subcategories;
  const brandRel = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  const invRel = Array.isArray(row.inventory)
    ? row.inventory[0]
    : row.inventory;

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
  const lowStockThreshold = invRel?.low_stock_threshold ?? 3;
  const allowBackorder = Boolean(invRel?.allow_backorder);
  const inStock = stockQty > 0 || allowBackorder;
  const stockStatus = getStockStatus({
    inStock,
    stockQty,
    lowStockThreshold,
    allowBackorder,
  });

  return {
    id: row.id,
    slug: row.slug,
    categoryId: row.category_id ?? "",
    subcategoryId: row.subcategory_id ?? null,
    brandName: brandRel?.name || row.brand_name_snapshot || "Appliance",
    brandSlug: brandRel?.slug ?? null,
    title: row.name,
    categoryName: catRel?.name ?? "Appliances",
    categorySlug: catRel?.slug ?? "appliances",
    subcategorySlug: subRel?.slug ?? null,
    imageUrl: sortedImages[0]?.url ?? null,
    keySpecs,
    highlights: row.short_description ? [row.short_description] : undefined,
    offerPrice: Number(row.selling_price),
    mrp: Number(row.mrp),
    inStock,
    stockQty,
    lowStockThreshold,
    allowBackorder,
    availabilityLabel: stockStatus.label,
    badges,
    deliverySummary: row.delivery_info ?? null,
    isDemoFixture: false,
    isFeatured: row.is_featured,
    isBestseller: row.is_bestseller,
    isNewArrival: row.is_new_arrival,
    isClearance: row.is_clearance,
    modelNumber: row.model_number,
    sku: row.sku,
    createdAt: row.created_at,
  };
}

function mapProductRowToDetail(row: RawProductRow): ProductDetailData {
  const catRel = Array.isArray(row.categories)
    ? row.categories[0]
    : row.categories;
  const subRel = Array.isArray(row.subcategories)
    ? row.subcategories[0]
    : row.subcategories;
  const brandRel = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  const invRel = Array.isArray(row.inventory)
    ? row.inventory[0]
    : row.inventory;

  const sortedImages = [...(row.product_images ?? [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return a.sort_order - b.sort_order;
  });

  const sortedSpecs = [...(row.product_specifications ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const stockQty = invRel?.stock_qty ?? 0;
  const lowStockThreshold = invRel?.low_stock_threshold ?? 3;
  const allowBackorder = Boolean(invRel?.allow_backorder);

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brandName: brandRel?.name || row.brand_name_snapshot || "Appliance",
    brandSlug: brandRel?.slug ?? null,
    modelNumber: row.model_number,
    sku: row.sku,
    categoryName: catRel?.name ?? "Appliances",
    categorySlug: catRel?.slug ?? "appliances",
    subcategoryName: subRel?.name ?? null,
    subcategorySlug: subRel?.slug ?? null,
    sellingPrice: Number(row.selling_price),
    mrp: Number(row.mrp),
    shortDescription: row.short_description,
    description: row.description ?? null,
    warrantySummary: row.warranty_summary ?? null,
    deliveryInfo: row.delivery_info,
    installationInfo: row.installation_info ?? null,
    inStock: stockQty > 0 || allowBackorder,
    stockQty,
    lowStockThreshold,
    allowBackorder,
    isFeatured: row.is_featured,
    isBestseller: row.is_bestseller,
    isNewArrival: row.is_new_arrival,
    isClearance: row.is_clearance,
    images: sortedImages.map((img, i) => ({
      id: img.id ?? `img-${i}`,
      url: img.url,
      altText: img.alt_text || row.name,
      isPrimary: img.is_primary,
    })),
    specifications: sortedSpecs.map((s, i) => ({
      id: s.id ?? `spec-${i}`,
      specGroup: s.spec_group || "General",
      specKey: s.spec_key,
      specValue: s.spec_value,
      isHighlight: s.is_highlight,
    })),
    seoTitle: row.seo_title ?? null,
    seoDescription: row.seo_description ?? null,
    ogImageUrl: row.og_image_url ?? null,
    createdAt: row.created_at,
  };
}

const PRODUCT_LIST_SELECT = `
  id, slug, name, category_id, subcategory_id, brand_name_snapshot, model_number, sku, selling_price, mrp,
  short_description, delivery_info, is_featured, is_bestseller, is_new_arrival, is_clearance, created_at,
  categories(name, slug),
  subcategories(name, slug),
  brands(name, slug),
  product_images(url, is_primary, sort_order),
  product_specifications(spec_key, spec_value, is_highlight, sort_order),
  inventory(stock_qty, low_stock_threshold, allow_backorder)
`;

const PRODUCT_DETAIL_SELECT = `
  id, slug, name, brand_name_snapshot, model_number, sku, selling_price, mrp,
  short_description, description, warranty_summary, delivery_info, installation_info,
  seo_title, seo_description, og_image_url,
  is_featured, is_bestseller, is_new_arrival, is_clearance, created_at,
  categories(name, slug),
  subcategories(name, slug),
  brands(name, slug),
  product_images(id, url, alt_text, is_primary, sort_order),
  product_specifications(id, spec_group, spec_key, spec_value, is_highlight, sort_order),
  inventory(stock_qty, low_stock_threshold, allow_backorder)
`;

const fetchPublishedProductsCached = unstable_cache(
  async (): Promise<PublishedProductListItem[]> => {
    const client = createPublicCatalogClient();
    if (!client) return [];

    try {
      const { data, error } = await client
        .from("products")
        .select(PRODUCT_LIST_SELECT)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(200);

      if (error || !data) return [];

      return (data as RawProductRow[]).map(mapProductRowToListItem);
    } catch {
      return [];
    }
  },
  ["gonal-published-products"],
  { tags: [CATALOG_CACHE_TAGS.products], revalidate: 300 }
);

export async function getPublishedProducts(): Promise<
  PublishedProductListItem[]
> {
  if (!isSupabaseConfigured()) return [];
  return fetchPublishedProductsCached();
}

const fetchPublishedProductBySlugCached = unstable_cache(
  async (slug: string): Promise<ProductDetailData | null> => {
    const client = createPublicCatalogClient();
    if (!client) return null;

    const { data, error } = await client
      .from("products")
      .select(PRODUCT_DETAIL_SELECT)
      .eq("status", "published")
      .eq("slug", slug)
      .maybeSingle();

    if (error || !data) return null;
    return mapProductRowToDetail(data as RawProductRow);
  },
  ["gonal-published-product-by-slug"],
  { tags: [CATALOG_CACHE_TAGS.products], revalidate: 300 }
);

export const getPublishedProductBySlug = cache(
  async (slug: string): Promise<ProductDetailData | null> => {
    const cleanSlug = slug.trim();
    if (!cleanSlug || !isSupabaseConfigured()) return null;
    return fetchPublishedProductBySlugCached(cleanSlug);
  }
);

export async function getSimilarPublishedProducts(
  productId: string,
  categorySlug: string,
  limit = 4
): Promise<PublishedProductListItem[]> {
  const all = await getPublishedProducts();
  return all
    .filter((p) => p.id !== productId && p.categorySlug === categorySlug)
    .slice(0, limit);
}

export async function getPublishedProductsForCompare(
  ids: string[]
): Promise<ProductDetailData[]> {
  const cleanIds = ids
    .map((id) => id.trim())
    .filter((id) => /^[0-9a-fA-F-]{36}$/.test(id))
    .slice(0, 3);

  if (cleanIds.length === 0 || !isSupabaseConfigured()) return [];
  const client = createPublicCatalogClient();
  if (!client) return [];

  const { data, error } = await client
    .from("products")
    .select(PRODUCT_DETAIL_SELECT)
    .eq("status", "published")
    .in("id", cleanIds);

  if (error || !data) return [];

  const byId = new Map(
    (data as RawProductRow[]).map((row) => [row.id, mapProductRowToDetail(row)])
  );

  // Preserve requested comparison order
  return cleanIds
    .map((id) => byId.get(id))
    .filter((item): item is ProductDetailData => Boolean(item));
}

export async function getPublishedProductsByIds(
  ids: string[]
): Promise<PublishedProductListItem[]> {
  const cleanIds = Array.from(
    new Set(
      ids
        .map((id) => id.trim())
        .filter((id) => /^[0-9a-fA-F-]{36}$/.test(id))
    )
  ).slice(0, 50);

  if (cleanIds.length === 0 || !isSupabaseConfigured()) return [];
  const client = createPublicCatalogClient();
  if (!client) return [];

  const { data, error } = await client
    .from("products")
    .select(PRODUCT_LIST_SELECT)
    .eq("status", "published")
    .in("id", cleanIds);

  if (error || !data) return [];

  const byId = new Map(
    (data as RawProductRow[]).map((row) => [
      row.id,
      mapProductRowToListItem(row),
    ])
  );

  return cleanIds
    .map((id) => byId.get(id))
    .filter((item): item is PublishedProductListItem => Boolean(item));
}

export async function queryPublishedCatalogue(
  filters: CatalogueFilterParams
): Promise<{
  products: PublishedProductListItem[];
  totalPublished: number;
  priceBounds: { min: number; max: number };
}> {
  const all = await getPublishedProducts();

  const prices = all
    .map((p) => p.offerPrice)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const priceBounds = {
    min: prices.length > 0 ? Math.min(...prices) : 0,
    max: prices.length > 0 ? Math.max(...prices) : 0,
  };

  let filtered = [...all];

  if (filters.category) {
    const targetCat = filters.category.toLowerCase();
    filtered = filtered.filter(
      (p) => p.categorySlug.toLowerCase() === targetCat
    );
  }

  if (filters.sub) {
    const targetSub = filters.sub.toLowerCase();
    filtered = filtered.filter(
      (p) => (p.subcategorySlug?.toLowerCase() ?? "") === targetSub
    );
  }

  if (filters.brand) {
    const targetBrand = filters.brand.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        (p.brandSlug?.toLowerCase() ?? "") === targetBrand ||
        p.brandName.toLowerCase() === targetBrand
    );
  }

  if (filters.q && filters.q.trim().length > 0) {
    const terms = filters.q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    filtered = filtered.filter((p) => {
      const haystack = [
        p.title,
        p.brandName,
        p.categoryName,
        p.modelNumber ?? "",
        p.sku,
        ...(p.keySpecs ?? []),
        ...(p.highlights ?? []),
      ]
        .join(" ")
        .toLowerCase();

      return terms.every((term) => haystack.includes(term));
    });
  }

  if (
    typeof filters.minPrice === "number" &&
    Number.isFinite(filters.minPrice) &&
    filters.minPrice >= 0
  ) {
    const minP = filters.minPrice;
    filtered = filtered.filter(
      (p) => p.offerPrice !== null && p.offerPrice >= minP
    );
  }

  if (
    typeof filters.maxPrice === "number" &&
    Number.isFinite(filters.maxPrice) &&
    filters.maxPrice > 0
  ) {
    const maxP = filters.maxPrice;
    filtered = filtered.filter(
      (p) => p.offerPrice !== null && p.offerPrice <= maxP
    );
  }

  if (filters.inStockOnly) {
    filtered = filtered.filter((p) => p.inStock);
  }

  const sort = filters.sort ?? "newest";
  filtered.sort((a, b) => {
    switch (sort) {
      case "price_asc":
        return (a.offerPrice ?? Number.MAX_SAFE_INTEGER) - (b.offerPrice ?? Number.MAX_SAFE_INTEGER);
      case "price_desc":
        return (b.offerPrice ?? 0) - (a.offerPrice ?? 0);
      case "discount_desc": {
        const discA =
          a.mrp !== null && a.offerPrice !== null
            ? calculateDiscountPercent(a.mrp, a.offerPrice)
            : 0;
        const discB =
          b.mrp !== null && b.offerPrice !== null
            ? calculateDiscountPercent(b.mrp, b.offerPrice)
            : 0;
        return discB - discA;
      }
      case "newest":
      default:
        return (
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
    }
  });

  return {
    products: filtered,
    totalPublished: all.length,
    priceBounds,
  };
}

export async function searchPublishedProducts(
  query: string
): Promise<PublishedProductListItem[]> {
  const { products } = await queryPublishedCatalogue({ q: query });
  return products;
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
      ordersCount: 0,
    };
  }

  const supabase = await createSupabaseServerClient();
  const [
    { count: categoriesCount },
    { count: subcategoriesCount },
    { count: brandsCount },
    { data: productStatuses },
    { data: lowStockRows },
    { count: ordersCount },
  ] = await Promise.all([
    supabase.from("categories").select("*", { count: "exact", head: true }),
    supabase.from("subcategories").select("*", { count: "exact", head: true }),
    supabase.from("brands").select("*", { count: "exact", head: true }),
    supabase.from("products").select("status"),
    supabase.from("inventory").select("stock_qty, low_stock_threshold"),
    supabase.from("orders").select("*", { count: "exact", head: true }),
  ]);

  let publishedProductsCount = 0;
  let draftProductsCount = 0;
  for (const row of productStatuses ?? []) {
    if (row.status === "published") publishedProductsCount += 1;
    else if (row.status === "draft") draftProductsCount += 1;
  }

  const lowStockCount = (lowStockRows ?? []).filter(
    (r) => r.stock_qty <= r.low_stock_threshold
  ).length;

  return {
    categoriesCount: categoriesCount ?? 0,
    subcategoriesCount: subcategoriesCount ?? 0,
    brandsCount: brandsCount ?? 0,
    publishedProductsCount,
    draftProductsCount,
    lowStockCount,
    ordersCount: ordersCount ?? 0,
  };
}
