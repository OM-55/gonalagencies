import type { CategoryNavItem, StoreBrandConfig } from "@/lib/config/store";
import type {
  ProductDetailData,
  PublishedProductListItem,
} from "@/lib/catalog/server";
import { formatINR } from "@/lib/utils";

const DEFAULT_PRODUCTION_URL = "https://gonalagencies.vercel.app";

/**
 * Resolves the canonical public origin for metadataBase, canonical URLs,
 * sitemap.xml, robots.txt, and JSON-LD structured data.
 */
export function getCanonicalSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return DEFAULT_PRODUCTION_URL;
}

export function toAbsoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedPath = pathOrUrl.startsWith("/")
    ? pathOrUrl
    : `/${pathOrUrl}`;
  return `${getCanonicalSiteUrl()}${normalizedPath}`;
}

/**
 * XSS-safe JSON-LD serializer (escapes `<` to `\u003c` per Next.js SEO guidance).
 */
export function serializeJsonLd(payload: Record<string, unknown>): string {
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

const CATEGORY_SEO_COPY: Record<
  string,
  { title: string; description: string }
> = {
  refrigerators: {
    title: "Refrigerators in Sakoli, Bhandara & Nagpur",
    description:
      "Shop single door, double door, and convertible refrigerators at Gonal showroom in Sakoli (near Bhandara). Transparent INR prices, brand warranty, Sakoli pickup & local delivery.",
  },
  "washing-machines": {
    title: "Washing Machines in Sakoli, Bhandara & Nagpur",
    description:
      "Compare front-load, top-load, and semi-automatic washing machines at Gonal, Sakoli. Verified showroom stock, authorized installation guidance, and local delivery across Bhandara & Nagpur.",
  },
  "air-conditioners": {
    title: "Air Conditioners (Split & Window AC) — Sakoli, Bhandara & Nagpur",
    description:
      "Explore energy-efficient inverter split and window air conditioners at Gonal Showroom, Sakoli. Built for Vidarbha summers with clear pricing, warranty support, and showroom pickup.",
  },
  televisions: {
    title: "Smart LED & 4K Televisions — Gonal Sakoli",
    description:
      "Browse HD, Full HD, and 4K Smart LED TVs at Gonal Showroom, Sakoli (near Bhandara). Genuine brand warranty, clear specifications, and delivery across Sakoli, Bhandara & Nagpur.",
  },
  "ceiling-fans": {
    title: "Ceiling Fans & BLDC Energy-Saving Fans — Gonal Sakoli",
    description:
      "Shop high-air-delivery and BLDC energy-saving ceiling fans at Gonal, Sakoli. Real showroom stock, transparent pricing, free Sakoli showroom pickup & nearby delivery.",
  },
  fans: {
    title: "Ceiling Fans, Table Fans & Cooling Fans — Gonal Sakoli",
    description:
      "Compare ceiling fans, BLDC fans, and table fans at Gonal Showroom, Sakoli (near Bhandara). Transparent INR prices, verified stock, and local delivery.",
  },
  "table-fans": {
    title: "Table Fans & Personal Fans — Gonal Sakoli",
    description:
      "Shop compact, high-speed table fans and room fans at Gonal Showroom, Sakoli. Dependable home cooling for households across Sakoli, Bhandara & Nagpur.",
  },
  "air-coolers": {
    title: "Air Coolers (Desert, Tower & Personal) — Sakoli, Bhandara & Nagpur",
    description:
      "Beat peak summer heat with desert, tower, and honeycomb air coolers from Gonal Showroom, Sakoli. Genuine models, clear pricing, showroom pickup & local delivery.",
  },
};

export function getCategorySeoMetadata(
  category: CategoryNavItem,
  activeSub?: { name: string; slug: string } | null
): { title: string; description: string } {
  if (activeSub) {
    return {
      title: `${activeSub.name} ${category.name} — Sakoli, Bhandara & Nagpur`,
      description: `Browse ${activeSub.name} models in ${category.name} at Gonal Showroom, Sakoli (near Bhandara, Maharashtra). Verified showroom pricing, genuine warranty, free showroom pickup, and delivery across Sakoli, Bhandara & Nagpur.`,
    };
  }

  const preset = CATEGORY_SEO_COPY[category.slug.toLowerCase()];
  const defaultTitle = preset?.title ?? `${category.name} — Gonal Showroom, Sakoli`;
  const defaultDescription =
    preset?.description ??
    (category.tagline
      ? `${category.tagline}. Shop ${category.name} at Gonal Showroom, Sakoli (near Bhandara) with transparent INR pricing, showroom pickup, and local delivery.`
      : `Shop genuine ${category.name} at Gonal Showroom, Sakoli (near Bhandara, Maharashtra) with transparent INR pricing, brand warranty, and delivery across Sakoli, Bhandara & Nagpur.`);

  return {
    title: category.seoTitle?.trim() || defaultTitle,
    description: category.seoDescription?.trim() || defaultDescription,
  };
}

export function getProductMetaDescription(product: ProductDetailData): string {
  if (product.seoDescription?.trim()) {
    return product.seoDescription.trim().slice(0, 165);
  }
  const parts: string[] = [];
  if (product.shortDescription?.trim()) {
    parts.push(product.shortDescription.trim());
  } else {
    parts.push(
      `Buy ${product.name}${product.modelNumber ? ` (${product.modelNumber})` : ""} by ${product.brandName} in ${product.categoryName} at Gonal Showroom, Sakoli.`
    );
  }
  if (Number.isFinite(product.sellingPrice) && product.sellingPrice > 0) {
    parts.push(`Price: ${formatINR(product.sellingPrice)}.`);
  }
  parts.push(
    product.inStock && product.stockQty > 0
      ? "In stock for Sakoli showroom pickup & local delivery."
      : product.allowBackorder
        ? "Available on showroom order at Gonal, Sakoli."
        : "Currently out of stock — check similar models at Gonal, Sakoli."
  );
  return parts.join(" ").slice(0, 165);
}

/**
 * Homepage Organization + WebSite (SearchAction) + ElectronicsStore JSON-LD.
 * Uses ONLY verified facts — never fabricates address, phone, hours, or ratings.
 */
export function buildHomepageJsonLd(
  brand: StoreBrandConfig
): Record<string, unknown> {
  const siteUrl = getCanonicalSiteUrl();
  const logoUrl = brand.logoLightUrl ? toAbsoluteUrl(brand.logoLightUrl) : undefined;

  const storeEntity: Record<string, unknown> = {
    "@type": "ElectronicsStore",
    "@id": `${siteUrl}/#store`,
    name: brand.storeName,
    url: siteUrl,
    description:
      brand.storeDescription ||
      "Home appliances & electronics showroom in Sakoli, near Bhandara, Maharashtra, serving Sakoli, Bhandara, Nagpur and nearby areas.",
    currenciesAccepted: "INR",
    address: {
      "@type": "PostalAddress",
      ...(brand.storeAddress ? { streetAddress: brand.storeAddress } : {}),
      addressLocality: "Sakoli",
      addressRegion: "Maharashtra",
      addressCountry: "IN",
    },
    areaServed: [
      { "@type": "City", name: "Sakoli" },
      { "@type": "City", name: "Bhandara" },
      { "@type": "City", name: "Nagpur" },
      { "@type": "State", name: "Maharashtra" },
    ],
  };

  if (logoUrl) {
    storeEntity.image = logoUrl;
    storeEntity.logo = logoUrl;
  }
  if (brand.contactPhone?.trim()) {
    storeEntity.telephone = brand.contactPhone.trim();
  }
  if (brand.storeHours?.trim()) {
    storeEntity.openingHours = brand.storeHours.trim();
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      storeEntity,
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: siteUrl,
        name: brand.storeName,
        inLanguage: "en-IN",
        publisher: { "@id": `${siteUrl}/#store` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${siteUrl}/search?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

/**
 * Product + Offer + BreadcrumbList JSON-LD for `/products/[slug]`.
 * Strictly reflects live DB price and inventory — ZERO invented ratings/reviews.
 */
export function buildProductPageJsonLd(
  product: ProductDetailData,
  brand: StoreBrandConfig
): Record<string, unknown> {
  const siteUrl = getCanonicalSiteUrl();
  const productUrl = `${siteUrl}/products/${encodeURIComponent(product.slug)}`;
  const validPrice =
    Number.isFinite(product.sellingPrice) && product.sellingPrice > 0;

  const availability =
    product.inStock && product.stockQty > 0
      ? "https://schema.org/InStock"
      : product.allowBackorder
        ? "https://schema.org/PreOrder"
        : "https://schema.org/OutOfStock";

  const images = product.images
    .map((img) => img.url)
    .filter(Boolean)
    .map(toAbsoluteUrl);

  const productNode: Record<string, unknown> = {
    "@type": "Product",
    "@id": `${productUrl}#product`,
    name: product.name,
    url: productUrl,
    sku: product.sku,
    category: product.subcategoryName
      ? `${product.categoryName} > ${product.subcategoryName}`
      : product.categoryName,
    description:
      product.shortDescription ||
      product.description ||
      `${product.name} by ${product.brandName} available at ${brand.storeName} showroom in Sakoli, Maharashtra.`,
    brand: {
      "@type": "Brand",
      name: product.brandName || brand.storeName,
    },
  };

  if (product.modelNumber?.trim()) {
    productNode.mpn = product.modelNumber.trim();
  }
  if (images.length > 0) {
    productNode.image = images;
  }

  if (validPrice) {
    productNode.offers = {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "INR",
      price: Number(product.sellingPrice.toFixed(2)),
      availability,
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        name: brand.storeName,
        url: siteUrl,
      },
    };
  }

  const breadcrumbItems: Record<string, unknown>[] = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: siteUrl,
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Appliances",
      item: `${siteUrl}/products`,
    },
    {
      "@type": "ListItem",
      position: 3,
      name: product.categoryName,
      item: `${siteUrl}/categories/${encodeURIComponent(product.categorySlug)}`,
    },
  ];

  if (product.subcategoryName && product.subcategorySlug) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 4,
      name: product.subcategoryName,
      item: `${siteUrl}/categories/${encodeURIComponent(product.categorySlug)}?sub=${encodeURIComponent(product.subcategorySlug)}`,
    });
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 5,
      name: product.name,
      item: productUrl,
    });
  } else {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 4,
      name: product.name,
      item: productUrl,
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      productNode,
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
    ],
  };
}

/**
 * Category CollectionPage + ItemList + BreadcrumbList JSON-LD.
 */
export function buildCategoryPageJsonLd(
  category: CategoryNavItem,
  products: readonly PublishedProductListItem[],
  activeSub?: { name: string; slug: string } | null
): Record<string, unknown> {
  const siteUrl = getCanonicalSiteUrl();
  const baseCatUrl = `${siteUrl}/categories/${encodeURIComponent(category.slug)}`;
  const pageUrl = activeSub
    ? `${baseCatUrl}?sub=${encodeURIComponent(activeSub.slug)}`
    : baseCatUrl;

  const breadcrumbItems: Record<string, unknown>[] = [
    { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
    {
      "@type": "ListItem",
      position: 2,
      name: "Appliances",
      item: `${siteUrl}/products`,
    },
    {
      "@type": "ListItem",
      position: 3,
      name: category.name,
      item: baseCatUrl,
    },
  ];

  if (activeSub) {
    breadcrumbItems.push({
      "@type": "ListItem",
      position: 4,
      name: activeSub.name,
      item: pageUrl,
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: activeSub ? `${activeSub.name} — ${category.name}` : category.name,
        url: pageUrl,
        inLanguage: "en-IN",
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: products.length,
          itemListElement: products.slice(0, 20).map((p, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            url: `${siteUrl}/products/${encodeURIComponent(p.slug)}`,
            name: p.title,
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems,
      },
    ],
  };
}
