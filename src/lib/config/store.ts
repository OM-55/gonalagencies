export interface StoreBrandConfig {
  storeName: string;
  storeDescription: string | null;
  logoLightUrl: string | null;
  logoDarkUrl: string | null;
  faviconUrl: string | null;
  contactPhone: string | null;
  contactWhatsApp: string | null;
  storeAddress: string | null;
  storeHours: string | null;
}

export interface SubcategoryNavItem {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
}

export interface CategoryNavItem {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  tagline: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  ogImageUrl?: string | null;
  iconKey:
    | "refrigerator"
    | "washing-machine"
    | "air-conditioner"
    | "television"
    | "ceiling-fan"
    | "table-fan"
    | "air-cooler"
    | "appliance";
  isActive: boolean;
  subcategories: SubcategoryNavItem[];
}

export interface HomepageBannerConfig {
  id: string;
  eyebrow: string | null;
  headline: string;
  subheadline: string | null;
  primaryCtaLabel: string | null;
  primaryCtaHref: string | null;
  secondaryCtaLabel: string | null;
  secondaryCtaHref: string | null;
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
}

export interface StorefrontCustomerSummary {
  userId: string;
  email: string;
  fullName: string | null;
  isAdmin?: boolean;
  adminRole?: "owner" | "manager" | "staff" | null;
}

export interface ProductCardData {
  id: string;
  slug: string;
  brandName: string;
  title: string;
  categoryName: string;
  categorySlug: string;
  imageUrl: string | null;
  keySpecs: string[];
  highlights?: string[];
  offerPrice: number | null;
  mrp: number | null;
  inStock: boolean;
  stockQty?: number;
  lowStockThreshold?: number;
  allowBackorder?: boolean;
  availabilityLabel?: string;
  badges?: string[];
  deliverySummary: string | null;
  /** Strictly true only for isolated dev-preview fixtures; never live catalog rows */
  isDemoFixture?: boolean;
}

export interface BrandShowcaseItem {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  monogram: string;
  categoryFocus: string;
  isActive: boolean;
  isDemoFixture?: boolean;
}

export interface SeasonalPromoItem {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  imageAlt: string;
  isActive: boolean;
}

export interface HomepageSectionVisibility {
  hero: boolean;
  categories: boolean;
  bestsellers: boolean;
  specialOffers: boolean;
  newArrivals: boolean;
  brands: boolean;
  featuredShowcase: boolean;
  seasonalPromotions: boolean;
  whyGonal: boolean;
}

export const DEFAULT_SECTION_VISIBILITY: HomepageSectionVisibility = {
  hero: true,
  categories: true,
  bestsellers: true,
  specialOffers: true,
  newArrivals: true,
  brands: true,
  featuredShowcase: true,
  seasonalPromotions: true,
  whyGonal: true,
};

/**
 * Neutral default brand configuration with zero fabricated business details.
 * Populated dynamically from the database in Phase 3 once the store owner enters details.
 */
export const DEFAULT_STORE_BRAND_CONFIG: StoreBrandConfig = {
  storeName: "Gonal",
  storeDescription:
    "Your neighbourhood home appliances & electronics showroom, now online for easy browsing and transparent product selection.",
  logoLightUrl: null,
  logoDarkUrl: null,
  faviconUrl: null,
  contactPhone: null,
  contactWhatsApp: null,
  storeAddress: null,
  storeHours: null,
};

/**
 * Default editorial brand introduction hero used when no admin campaign banner is active.
 * Contains zero fabricated discounts or promotional claims.
 */
export const DEFAULT_HERO_BANNER: HomepageBannerConfig = {
  id: "default-brand-intro",
  eyebrow: "Home Appliances & Electronics",
  headline: "Dependable appliances for every Indian home.",
  subheadline:
    "Explore refrigerators, air conditioners, washing machines, televisions, fans, and coolers from a real neighbourhood showroom built on honest guidance.",
  primaryCtaLabel: "Explore Categories",
  primaryCtaHref: "#categories",
  secondaryCtaLabel: "Browse Appliances",
  secondaryCtaHref: "/products",
  desktopImageUrl: "/images/hero-appliances.jpg",
  mobileImageUrl: "/images/hero-appliances.jpg",
};

/**
 * Initial top-level taxonomy matching Gonal's business scope with studio photography.
 * Categories and subcategories remain dynamically manageable via Admin Catalog.
 */
export const DEFAULT_CATEGORY_TAXONOMY: readonly CategoryNavItem[] = [
  {
    id: "cat-refrigerators",
    name: "Refrigerators",
    slug: "refrigerators",
    imageUrl: "/images/cat-refrigerator.jpg",
    tagline: "Single door, double door & convertible cooling",
    iconKey: "refrigerator",
    isActive: true,
    subcategories: [
      { id: "sub-ref-single", name: "Single Door", slug: "single-door", isActive: true },
      { id: "sub-ref-double", name: "Double Door", slug: "double-door", isActive: true },
    ],
  },
  {
    id: "cat-washing-machines",
    name: "Washing Machines",
    slug: "washing-machines",
    imageUrl: "/images/cat-washing-machine.jpg",
    tagline: "Front-load, top-load & semi-automatic",
    iconKey: "washing-machine",
    isActive: true,
    subcategories: [
      { id: "sub-wm-front", name: "Front Load", slug: "front-load", isActive: true },
      { id: "sub-wm-top", name: "Top Load", slug: "top-load", isActive: true },
      { id: "sub-wm-semi", name: "Semi Automatic", slug: "semi-automatic", isActive: true },
    ],
  },
  {
    id: "cat-air-conditioners",
    name: "Air Conditioners",
    slug: "air-conditioners",
    imageUrl: "/images/cat-air-conditioner.jpg",
    tagline: "Inverter split & window cooling systems",
    iconKey: "air-conditioner",
    isActive: true,
    subcategories: [
      { id: "sub-ac-split", name: "Split AC", slug: "split-ac", isActive: true },
      { id: "sub-ac-window", name: "Window AC", slug: "window-ac", isActive: true },
    ],
  },
  {
    id: "cat-televisions",
    name: "Televisions",
    slug: "televisions",
    imageUrl: "/images/cat-television.jpg",
    tagline: "HD, Full HD & 4K Smart LED displays",
    iconKey: "television",
    isActive: true,
    subcategories: [
      { id: "sub-tv-smart", name: "Smart LED TVs", slug: "smart-led-tvs", isActive: true },
      { id: "sub-tv-4k", name: "4K Ultra HD TVs", slug: "4k-ultra-hd", isActive: true },
    ],
  },
  {
    id: "cat-ceiling-fans",
    name: "Ceiling Fans",
    slug: "ceiling-fans",
    imageUrl: "/images/cat-ceiling-fan.jpg",
    tagline: "High-air delivery & BLDC energy savers",
    iconKey: "ceiling-fan",
    isActive: true,
    subcategories: [],
  },
  {
    id: "cat-table-fans",
    name: "Table Fans",
    slug: "table-fans",
    imageUrl: "/images/cat-table-fan.jpg",
    tagline: "Compact high-speed personal & room fans",
    iconKey: "table-fan",
    isActive: true,
    subcategories: [],
  },
  {
    id: "cat-air-coolers",
    name: "Air Coolers",
    slug: "air-coolers",
    imageUrl: "/images/cat-air-cooler.jpg",
    tagline: "Desert, tower & personal honeycomb coolers",
    iconKey: "air-cooler",
    isActive: true,
    subcategories: [],
  },
];

export const DEFAULT_SEASONAL_PROMOS: readonly SeasonalPromoItem[] = [
  {
    id: "promo-cooling-comfort",
    eyebrow: "Summer & All-Season Cooling",
    title: "Keep every room comfortable through peak heat.",
    description:
      "Compare split air conditioners, desert coolers, and energy-saving ceiling fans chosen for Indian summers and voltage conditions.",
    ctaLabel: "Explore Cooling Range",
    ctaHref: "/categories/air-conditioners",
    imageUrl: "/images/seasonal-cooling.jpg",
    imageAlt: "Modern living room equipped with a split air conditioner and ceiling fan",
    isActive: true,
  },
  {
    id: "promo-home-essentials",
    eyebrow: "Kitchen & Laundry Care",
    title: "Built for daily family routines.",
    description:
      "Browse frost-free refrigerators and automatic washing machines sized for compact apartments and large joint families alike.",
    ctaLabel: "Explore Home Essentials",
    ctaHref: "/categories/refrigerators",
    imageUrl: "/images/feature-showcase.jpg",
    imageAlt: "Modern kitchen and utility corner with stainless-steel refrigerator and front-load washing machine",
    isActive: true,
  },
];
