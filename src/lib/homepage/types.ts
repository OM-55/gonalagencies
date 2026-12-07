import { z } from "zod";
import {
  DEFAULT_HERO_BANNER,
  type ProductCardData,
} from "@/lib/config/store";

export type HomepageSectionType =
  | "hero"
  | "category_showcase"
  | "product_collection"
  | "editorial_banner"
  | "brand_showcase"
  | "trust_pillars";

export type HomepageSectionLayout =
  | "hero_editorial"
  | "category_bento"
  | "product_grid"
  | "asymmetric_collection"
  | "spotlight_banner"
  | "promo_split"
  | "brand_wall"
  | "trust_editorial";

export type HomepageSurfaceTone =
  | "canvas"
  | "surface"
  | "accent_band"
  | "dark_editorial";

export type HomepageSourceMode =
  | "manual_products"
  | "categories"
  | "subcategories"
  | "flag_bestsellers"
  | "flag_new_arrivals"
  | "flag_featured"
  | "flag_clearance"
  | "all_latest";

export interface HomepageSectionConfig {
  sectionType: HomepageSectionType;
  layout: HomepageSectionLayout;
  eyebrow: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel: string;
  secondaryCtaHref: string;
  bannerImageUrl: string | null;
  mobileImageUrl: string | null;
  surfaceTone: HomepageSurfaceTone;
  sourceMode: HomepageSourceMode;
  productIds: string[];
  categoryIds: string[];
  subcategoryIds: string[];
  maxItems: number;
}

export interface HomepageSectionRecord {
  id: string;
  sectionKey: string;
  title: string;
  sortOrder: number;
  isVisible: boolean;
  config: HomepageSectionConfig;
  updatedAt?: string;
}

export interface RawHomepageSectionRow {
  id: string;
  section_key: string;
  title: string;
  sort_order: number;
  is_visible: boolean;
  config: Record<string, unknown> | null;
  updated_at?: string;
}

export interface HomepageResolvableProduct extends ProductCardData {
  categoryId?: string;
  subcategoryId?: string | null;
  isFeatured?: boolean;
  isBestseller?: boolean;
  isNewArrival?: boolean;
  isClearance?: boolean;
}

export const homepageSectionConfigSchema = z.object({
  sectionType: z
    .enum([
      "hero",
      "category_showcase",
      "product_collection",
      "editorial_banner",
      "brand_showcase",
      "trust_pillars",
    ])
    .default("product_collection"),
  layout: z
    .enum([
      "hero_editorial",
      "category_bento",
      "product_grid",
      "asymmetric_collection",
      "spotlight_banner",
      "promo_split",
      "brand_wall",
      "trust_editorial",
    ])
    .default("product_grid"),
  eyebrow: z.string().trim().max(80).default(""),
  subtitle: z.string().trim().max(320).default(""),
  ctaLabel: z.string().trim().max(60).default(""),
  ctaHref: z.string().trim().max(200).default(""),
  secondaryCtaLabel: z.string().trim().max(60).default(""),
  secondaryCtaHref: z.string().trim().max(200).default(""),
  bannerImageUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  mobileImageUrl: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  surfaceTone: z
    .enum(["canvas", "surface", "accent_band", "dark_editorial"])
    .default("canvas"),
  sourceMode: z
    .enum([
      "manual_products",
      "categories",
      "subcategories",
      "flag_bestsellers",
      "flag_new_arrivals",
      "flag_featured",
      "flag_clearance",
      "all_latest",
    ])
    .default("all_latest"),
  productIds: z.array(z.string().uuid()).max(24).default([]),
  categoryIds: z.array(z.string().uuid()).max(24).default([]),
  subcategoryIds: z.array(z.string().uuid()).max(32).default([]),
  maxItems: z.coerce.number().int().min(1).max(12).default(4),
});

export const homepageSectionInputSchema = z.object({
  id: z.string().trim().min(1).max(80),
  sectionKey: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9_-]+$/i, "Section key must use letters, numbers, hyphens, or underscores."),
  title: z.string().trim().min(2, "Section title is required.").max(140),
  sortOrder: z.coerce.number().int().min(0).max(999),
  isVisible: z.boolean(),
  config: homepageSectionConfigSchema,
});

export const publishHomepagePayloadSchema = z.object({
  sections: z
    .array(homepageSectionInputSchema)
    .min(1, "Keep at least one section on the homepage.")
    .max(24, "Maximum 24 homepage sections allowed."),
});

export const BUILTIN_BANNER_LIBRARY: readonly {
  label: string;
  url: string;
  tag: string;
}[] = [
  {
    label: "Modern Showroom Living & Kitchen",
    url: "/images/hero-appliances.jpg",
    tag: "Hero",
  },
  {
    label: "Stainless Kitchen & Laundry Suite",
    url: "/images/feature-showcase.jpg",
    tag: "Home Essentials",
  },
  {
    label: "Summer Cooling Interior",
    url: "/images/seasonal-cooling.jpg",
    tag: "Cooling Range",
  },
  {
    label: "Split Air Conditioner Studio",
    url: "/images/cat-air-conditioner.jpg",
    tag: "AC",
  },
  {
    label: "Double Door Refrigerator Studio",
    url: "/images/cat-refrigerator.jpg",
    tag: "Refrigerator",
  },
  {
    label: "4K Smart Television Living Room",
    url: "/images/cat-television.jpg",
    tag: "Television",
  },
  {
    label: "Front Load Washing Machine Studio",
    url: "/images/cat-washing-machine.jpg",
    tag: "Laundry",
  },
  {
    label: "BLDC Ceiling Fan Minimalist Room",
    url: "/images/cat-ceiling-fan.jpg",
    tag: "Fans",
  },
];

export const SECTION_LAYOUT_OPTIONS: readonly {
  value: HomepageSectionLayout;
  label: string;
  description: string;
  compatibleTypes: readonly HomepageSectionType[];
}[] = [
  {
    value: "hero_editorial",
    label: "Editorial Hero Showcase",
    description: "Architectural split hero with bold typography, CTAs, and full-bleed lifestyle visual.",
    compatibleTypes: ["hero"],
  },
  {
    value: "category_bento",
    label: "Bento Category Showcase",
    description: "Asymmetric flagship department card paired with crisp category tiles.",
    compatibleTypes: ["category_showcase"],
  },
  {
    value: "product_grid",
    label: "Curated 4-Column Grid",
    description: "Balanced 2-col mobile / 4-col desktop product cards with editorial header.",
    compatibleTypes: ["product_collection"],
  },
  {
    value: "asymmetric_collection",
    label: "Asymmetric Collection Showcase",
    description: "Tall editorial story banner paired with curated products beside it.",
    compatibleTypes: ["product_collection"],
  },
  {
    value: "spotlight_banner",
    label: "Editorial Spotlight Band",
    description: "High-impact full-width showcase featuring a hero appliance or curated lineup.",
    compatibleTypes: ["product_collection", "editorial_banner"],
  },
  {
    value: "promo_split",
    label: "Split Promotional Editorial",
    description: "Two-column campaign showcase with lifestyle photography and call-to-action.",
    compatibleTypes: ["editorial_banner"],
  },
  {
    value: "brand_wall",
    label: "Architectural Brand Wall",
    description: "Hairline-divided multi-brand showroom directory.",
    compatibleTypes: ["brand_showcase"],
  },
  {
    value: "trust_editorial",
    label: "Showroom Trust Pillars",
    description: "Verified local showroom info, warranty, and installation confidence band.",
    compatibleTypes: ["trust_pillars"],
  },
];

const DEFAULT_CONFIG_BY_KEY: Record<
  string,
  { title: string; config: HomepageSectionConfig }
> = {
  hero: {
    title: DEFAULT_HERO_BANNER.headline,
    config: {
      sectionType: "hero",
      layout: "hero_editorial",
      eyebrow: DEFAULT_HERO_BANNER.eyebrow ?? "Home Appliances & Electronics",
      subtitle: DEFAULT_HERO_BANNER.subheadline ?? "",
      ctaLabel: DEFAULT_HERO_BANNER.primaryCtaLabel ?? "Explore Categories",
      ctaHref: DEFAULT_HERO_BANNER.primaryCtaHref ?? "#categories",
      secondaryCtaLabel:
        DEFAULT_HERO_BANNER.secondaryCtaLabel ?? "Browse Appliances",
      secondaryCtaHref: DEFAULT_HERO_BANNER.secondaryCtaHref ?? "/products",
      bannerImageUrl: DEFAULT_HERO_BANNER.desktopImageUrl,
      mobileImageUrl: DEFAULT_HERO_BANNER.mobileImageUrl,
      surfaceTone: "surface",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  categories: {
    title: "Shop by Category",
    config: {
      sectionType: "category_showcase",
      layout: "category_bento",
      eyebrow: "Explore Departments",
      subtitle:
        "Select an appliance category to explore features, capacities, and models stocked at Gonal.",
      ctaLabel: "All Appliances",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 8,
    },
  },
  bestsellers: {
    title: "Best Sellers",
    config: {
      sectionType: "product_collection",
      layout: "product_grid",
      eyebrow: "Most Chosen for Daily Use",
      subtitle:
        "Dependable everyday appliances trusted by households across the neighbourhood.",
      ctaLabel: "Browse All",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "flag_bestsellers",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  special_offers: {
    title: "Honest pricing on essential home appliances, all year round.",
    config: {
      sectionType: "editorial_banner",
      layout: "promo_split",
      eyebrow: "Special Offers & Showroom Value",
      subtitle:
        "Clear showroom pricing, transparent specifications, and direct store guidance before you buy.",
      ctaLabel: "Explore Appliance Range",
      ctaHref: "/products",
      secondaryCtaLabel: "Visit or Contact Showroom",
      secondaryCtaHref: "/support",
      bannerImageUrl: "/images/feature-showcase.jpg",
      mobileImageUrl: null,
      surfaceTone: "dark_editorial",
      sourceMode: "flag_clearance",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  new_arrivals: {
    title: "New Arrivals",
    config: {
      sectionType: "product_collection",
      layout: "asymmetric_collection",
      eyebrow: "Fresh Showroom Additions",
      subtitle:
        "Newly arrived energy-saving inverter appliances, smart TVs, and high-efficiency cooling.",
      ctaLabel: "Explore New Models",
      ctaHref: "/products?sort=newest",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/seasonal-cooling.jpg",
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "flag_new_arrivals",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  brands: {
    title: "Shop by Brand",
    config: {
      sectionType: "brand_showcase",
      layout: "brand_wall",
      eyebrow: "Multi-Brand Electronics Retail",
      subtitle:
        "Independent multi-brand selection curated by our showroom team.",
      ctaLabel: "",
      ctaHref: "",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 12,
    },
  },
  featured_showcase: {
    title: "Featured Appliances",
    config: {
      sectionType: "product_collection",
      layout: "spotlight_banner",
      eyebrow: "Showroom Spotlight",
      subtitle:
        "Handpicked flagship models recommended for performance, efficiency, and long-term durability.",
      ctaLabel: "View All Featured",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/feature-showcase.jpg",
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "flag_featured",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  seasonal_promotions: {
    title: "Explore Cooling Range",
    config: {
      sectionType: "editorial_banner",
      layout: "promo_split",
      eyebrow: "Summer Cooling Ready",
      subtitle:
        "Beat peak summer heat with inverter ACs, BLDC ceiling fans, and high-airflow room coolers.",
      ctaLabel: "Shop Cooling Range",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/seasonal-cooling.jpg",
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  why_gonal: {
    title: "Why shop at Gonal?",
    config: {
      sectionType: "trust_pillars",
      layout: "trust_editorial",
      eyebrow: "Showroom Confidence",
      subtitle:
        "We combine the convenience of online browsing with the accountability of a real local electronics store.",
      ctaLabel: "Store Support & Contact",
      ctaHref: "/support",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 6,
    },
  },
};

export const HOMEPAGE_STARTER_TEMPLATES: readonly {
  templateId: string;
  label: string;
  badge: string;
  title: string;
  config: HomepageSectionConfig;
}[] = [
  {
    templateId: "home-essentials",
    label: "Explore Home Essentials",
    badge: "Curated Collection",
    title: "Explore Home Essentials",
    config: {
      sectionType: "product_collection",
      layout: "asymmetric_collection",
      eyebrow: "Curated For Every Home",
      subtitle:
        "Core kitchen, laundry, and entertainment appliances handpicked across categories.",
      ctaLabel: "Explore Collection",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/feature-showcase.jpg",
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "manual_products",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "cooling-range",
    label: "Explore Cooling Range",
    badge: "Cross-Category",
    title: "Explore Cooling Range",
    config: {
      sectionType: "product_collection",
      layout: "asymmetric_collection",
      eyebrow: "Summer Ready Lineup",
      subtitle:
        "Combine inverter ACs, high-speed BLDC fans, and air coolers into one tailored collection.",
      ctaLabel: "Shop Cooling",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/seasonal-cooling.jpg",
      mobileImageUrl: null,
      surfaceTone: "dark_editorial",
      sourceMode: "manual_products",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "bestsellers-grid",
    label: "Best Sellers",
    badge: "Product Grid",
    title: "Best Sellers",
    config: {
      sectionType: "product_collection",
      layout: "product_grid",
      eyebrow: "Customer Favourites",
      subtitle: "Most popular models chosen by families this season.",
      ctaLabel: "View All",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "flag_bestsellers",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "featured-spotlight",
    label: "Featured Appliances",
    badge: "Spotlight",
    title: "Featured Appliances",
    config: {
      sectionType: "product_collection",
      layout: "spotlight_banner",
      eyebrow: "Showroom Spotlight",
      subtitle: "Flagship picks highlighted for energy efficiency and build quality.",
      ctaLabel: "Explore Featured",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: "/images/hero-appliances.jpg",
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "flag_featured",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "new-arrivals",
    label: "New Arrivals",
    badge: "Fresh Stock",
    title: "New Arrivals",
    config: {
      sectionType: "product_collection",
      layout: "product_grid",
      eyebrow: "Just Landed",
      subtitle: "Latest models added to our showroom floor.",
      ctaLabel: "Browse New",
      ctaHref: "/products?sort=newest",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "surface",
      sourceMode: "flag_new_arrivals",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "special-offers",
    label: "Special Offers",
    badge: "Promo Banner",
    title: "Special Showroom Offers",
    config: {
      sectionType: "editorial_banner",
      layout: "promo_split",
      eyebrow: "Limited Time Value",
      subtitle: "Discover top discounts, combo savings, and transparent showroom deals.",
      ctaLabel: "Shop Offers",
      ctaHref: "/products?sort=discount_desc",
      secondaryCtaLabel: "Contact Showroom",
      secondaryCtaHref: "/support",
      bannerImageUrl: "/images/feature-showcase.jpg",
      mobileImageUrl: null,
      surfaceTone: "accent_band",
      sourceMode: "flag_clearance",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 4,
    },
  },
  {
    templateId: "category-bento",
    label: "Category Bento Showcase",
    badge: "Categories",
    title: "Shop by Category",
    config: {
      sectionType: "category_showcase",
      layout: "category_bento",
      eyebrow: "Explore Departments",
      subtitle: "Browse appliances organized cleanly by room and function.",
      ctaLabel: "All Appliances",
      ctaHref: "/products",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      bannerImageUrl: null,
      mobileImageUrl: null,
      surfaceTone: "canvas",
      sourceMode: "all_latest",
      productIds: [],
      categoryIds: [],
      subcategoryIds: [],
      maxItems: 8,
    },
  },
];

export function createDefaultHomepageSections(): HomepageSectionRecord[] {
  const orderedKeys = [
    "hero",
    "categories",
    "bestsellers",
    "special_offers",
    "new_arrivals",
    "brands",
    "featured_showcase",
    "why_gonal",
  ] as const;

  return orderedKeys.map((key, idx) => {
    const preset = DEFAULT_CONFIG_BY_KEY[key];
    return {
      id: `default-${key}`,
      sectionKey: key,
      title: preset.title,
      sortOrder: idx + 1,
      isVisible: true,
      config: { ...preset.config },
    };
  });
}

export function normalizeHomepageSectionRow(
  row: RawHomepageSectionRow
): HomepageSectionRecord {
  const key = row.section_key;
  const fallback = DEFAULT_CONFIG_BY_KEY[key];
  const rawConfig =
    row.config && typeof row.config === "object" ? row.config : {};
  const hasExplicitConfig = Object.keys(rawConfig).length > 0;

  const mergedRaw = hasExplicitConfig
    ? { ...(fallback?.config ?? {}), ...rawConfig }
    : (fallback?.config ?? {});

  const parsed = homepageSectionConfigSchema.safeParse(mergedRaw);
  const config: HomepageSectionConfig = parsed.success
    ? parsed.data
    : homepageSectionConfigSchema.parse({});

  // For untouched legacy seeded rows whose title was generic ("Promotional Hero"),
  // upgrade display headline cleanly while keeping user-edited titles verbatim.
  const title =
    !hasExplicitConfig && fallback && row.title === "Promotional Hero"
      ? fallback.title
      : row.title;

  return {
    id: row.id,
    sectionKey: row.section_key,
    title,
    sortOrder: row.sort_order,
    isVisible: row.is_visible,
    config,
    updatedAt: row.updated_at,
  };
}

/**
 * Resolves the ordered list of published products for any CMS homepage section.
 * Works identically on the Server (live storefront) and Client (Admin live preview).
 */
export function resolveProductsForSection<T extends HomepageResolvableProduct>(
  section: HomepageSectionRecord,
  allProducts: readonly T[]
): T[] {
  const { sourceMode, productIds, categoryIds, subcategoryIds, maxItems } =
    section.config;
  const limit = Math.max(1, Math.min(12, maxItems || 4));

  if (allProducts.length === 0) return [];

  if (sourceMode === "manual_products") {
    if (productIds.length === 0) return [];
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    return productIds
      .map((id) => byId.get(id))
      .filter((p): p is T => Boolean(p))
      .slice(0, limit);
  }

  if (sourceMode === "categories") {
    if (categoryIds.length === 0) return allProducts.slice(0, limit);
    const idSet = new Set(categoryIds);
    return allProducts
      .filter((p) => Boolean(p.categoryId && idSet.has(p.categoryId)))
      .slice(0, limit);
  }

  if (sourceMode === "subcategories") {
    if (subcategoryIds.length === 0) return allProducts.slice(0, limit);
    const subSet = new Set(subcategoryIds);
    return allProducts
      .filter((p) => Boolean(p.subcategoryId && subSet.has(p.subcategoryId)))
      .slice(0, limit);
  }

  if (sourceMode === "flag_bestsellers") {
    const matched = allProducts.filter((p) => p.isBestseller);
    return (matched.length > 0 ? matched : allProducts).slice(0, limit);
  }

  if (sourceMode === "flag_new_arrivals") {
    const matched = allProducts.filter((p) => p.isNewArrival);
    return (matched.length > 0 ? matched : allProducts).slice(0, limit);
  }

  if (sourceMode === "flag_featured") {
    const matched = allProducts.filter((p) => p.isFeatured);
    return (matched.length > 0 ? matched : allProducts).slice(0, limit);
  }

  if (sourceMode === "flag_clearance") {
    const matched = allProducts.filter((p) => p.isClearance);
    return (matched.length > 0 ? matched : allProducts).slice(0, limit);
  }

  return allProducts.slice(0, limit);
}

/**
 * Matches curated local studio category photography when an admin category
 * has no uploaded image yet — keeps bento & category tiles visually rich.
 */
export function getCategoryFallbackImage(slug: string, name: string): string | null {
  const s = `${slug} ${name}`.toLowerCase();
  if (s.includes("fridge") || s.includes("refrigerator")) {
    return "/images/cat-refrigerator.jpg";
  }
  if (s.includes("wash")) {
    return "/images/cat-washing-machine.jpg";
  }
  if (s.includes("ac") || s.includes("air-conditioner") || s.includes("conditioner")) {
    return "/images/cat-air-conditioner.jpg";
  }
  if (s.includes("tv") || s.includes("television")) {
    return "/images/cat-television.jpg";
  }
  if (s.includes("table-fan")) {
    return "/images/cat-table-fan.jpg";
  }
  if (s.includes("fan")) {
    return "/images/cat-ceiling-fan.jpg";
  }
  if (s.includes("cooler")) {
    return "/images/cat-air-cooler.jpg";
  }
  return null;
}
